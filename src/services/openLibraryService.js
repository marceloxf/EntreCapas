const { pool } = require('../config/db');
const { criarErro } = require('../middlewares/erros');
const livroService = require('./livroService');

const OPEN_LIBRARY_BASE = 'https://openlibrary.org';

// Verifica se um texto é um ISBN válido (10 ou 13 dígitos, sem expressões regulares)
function isbnEhValido(isbn) {
  if (isbn.length !== 10 && isbn.length !== 13) {
    return false;
  }

  for (let i = 0; i < isbn.length; i++) {
    const letra = isbn[i];
    const ehDigito = letra >= '0' && letra <= '9';
    const ehXFinal = isbn.length === 10 && i === isbn.length - 1 && letra === 'X';

    if (!ehDigito && !ehXFinal) {
      return false;
    }
  }

  return true;
}

// Limpa espaços e hífenes e valida o ISBN
function normalizarIsbn(valor) {
  let limpo = '';
  if (typeof valor === 'string') {
    limpo = valor.replaceAll(' ', '').replaceAll('-', '').toUpperCase();
  }

  if (!isbnEhValido(limpo)) {
    throw criarErro(400, 'ISBN inválido. Indica 10 ou 13 dígitos.');
  }

  return limpo;
}

// Faz um pedido GET à Open Library e devolve o JSON (ou null se der 404)
async function fetchJson(url) {
  let resposta;
  try {
    resposta = await fetch(url, {
      headers: { 'User-Agent': 'EntreCapas-PIS/1.0' },
    });
  } catch (erro) {
    throw criarErro(502, 'Não foi possível contactar a Open Library API.');
  }

  if (resposta.status === 404) {
    return null;
  }
  if (!resposta.ok) {
    throw criarErro(502, 'Não foi possível contactar a Open Library API.');
  }

  return resposta.json();
}

// A descrição da Open Library pode vir como texto simples ou como objeto { value: "..." }
function extrairTextoDescricao(desc) {
  if (typeof desc === 'string' && desc.trim() !== '') {
    return desc.trim();
  }
  if (desc && typeof desc.value === 'string' && desc.value.trim() !== '') {
    return desc.value.trim();
  }
  return null;
}

// Procura um ano de 4 dígitos (entre 1000 e 2099) dentro de uma data em texto
function extrairAno(texto) {
  const str = String(texto || '');
  for (let i = 0; i <= str.length - 4; i++) {
    const pedaco = str.slice(i, i + 4);
    const numero = Number(pedaco);
    if (Number.isInteger(numero) && numero >= 1000 && numero <= 2099) {
      return numero;
    }
  }
  return null;
}

// Escolhe o primeiro ISBN-13 válido da lista (ou ISBN-10 se não houver ISBN-13)
function escolherIsbn(lista) {
  if (!Array.isArray(lista)) {
    return null;
  }

  const validos = [];
  for (let i = 0; i < lista.length; i++) {
    const limpo = String(lista[i]).replaceAll(' ', '').replaceAll('-', '').toUpperCase();
    if (isbnEhValido(limpo)) {
      validos.push(limpo);
    }
  }

  for (let i = 0; i < validos.length; i++) {
    if (validos[i].length === 13) {
      return validos[i];
    }
  }

  if (validos.length > 0) {
    return validos[0];
  }
  return null;
}

// Guarda até 3 géneros curtos e sem duplicados
function limparGeneros(subjects) {
  if (!Array.isArray(subjects)) {
    return [];
  }

  const unicos = [];
  const vistos = [];

  for (let i = 0; i < subjects.length; i++) {
    if (typeof subjects[i] !== 'string') {
      continue;
    }
    const nome = subjects[i].trim();
    if (nome === '' || nome.length > 80) {
      continue;
    }

    const chave = nome.toLowerCase();
    if (vistos.includes(chave)) {
      continue;
    }

    vistos.push(chave);
    unicos.push(nome);

    if (unicos.length >= 3) {
      break;
    }
  }

  return unicos;
}

// Serviço composto 1: pesquisa livros na Open Library e marca os que já existem na BD local
async function pesquisarExterno(query) {
  if (!query) {
    query = {};
  }

  let termo = '';
  if (typeof query.q === 'string') {
    termo = query.q.trim();
  }
  if (termo.length < 2) {
    throw criarErro(400, 'Indica pelo menos 2 caracteres para pesquisar.');
  }

  let limit = 10;
  if (query.limit !== undefined) {
    const limitNumero = Number(query.limit);
    if (Number.isInteger(limitNumero) && limitNumero >= 1) {
      limit = limitNumero;
    }
  }
  if (limit > 20) {
    limit = 20;
  }

  // 1. Pedir resultados à Open Library
  const params = new URLSearchParams({
    q: termo,
    limit: String(limit),
    fields: 'title,author_name,first_publish_year,isbn,number_of_pages_median,cover_i,subject',
  });
  const data = await fetchJson(OPEN_LIBRARY_BASE + '/search.json?' + params.toString());

  let docs = [];
  if (data && Array.isArray(data.docs)) {
    docs = data.docs;
  }

  // 2. Organizar cada resultado e recolher os ISBNs encontrados
  const resultados = [];
  const isbns = [];

  for (let i = 0; i < docs.length; i++) {
    const doc = docs[i];
    const isbn = escolherIsbn(doc.isbn);

    let capaUrl = null;
    if (isbn) {
      capaUrl = 'https://covers.openlibrary.org/b/isbn/' + isbn + '-L.jpg';
      if (!isbns.includes(isbn)) {
        isbns.push(isbn);
      }
    } else if (doc.cover_i) {
      capaUrl = 'https://covers.openlibrary.org/b/id/' + doc.cover_i + '-L.jpg';
    }

    let autores = [];
    if (Array.isArray(doc.author_name)) {
      autores = doc.author_name.slice(0, 5);
    }

    let titulo = 'Sem título';
    if (doc.title) {
      titulo = doc.title;
    }

    let anoPublicacao = null;
    if (doc.first_publish_year) {
      anoPublicacao = doc.first_publish_year;
    }

    let numPaginas = null;
    if (doc.number_of_pages_median) {
      numPaginas = doc.number_of_pages_median;
    }

    resultados.push({
      titulo: titulo,
      autores: autores,
      isbn: isbn,
      ano_publicacao: anoPublicacao,
      num_paginas: numPaginas,
      capa_url: capaUrl,
      generos: limparGeneros(doc.subject),
    });
  }

  // 3. Verificar quais destes ISBNs já existem na nossa base de dados
  let livrosLocais = [];
  if (isbns.length > 0) {
    const [linhas] = await pool.query(
      'SELECT id_livro, isbn FROM livros WHERE isbn IN (?)',
      [isbns]
    );
    livrosLocais = linhas;
  }

  const dados = [];
  for (let i = 0; i < resultados.length; i++) {
    const item = resultados[i];
    let idLivroLocal = null;

    if (item.isbn) {
      for (let j = 0; j < livrosLocais.length; j++) {
        if (livrosLocais[j].isbn === item.isbn) {
          idLivroLocal = livrosLocais[j].id_livro;
          break;
        }
      }
    }

    dados.push({
      titulo: item.titulo,
      autores: item.autores,
      isbn: item.isbn,
      ano_publicacao: item.ano_publicacao,
      num_paginas: item.num_paginas,
      capa_url: item.capa_url,
      generos: item.generos,
      ja_existe_local: idLivroLocal !== null,
      id_livro_local: idLivroLocal,
    });
  }

  let total = dados.length;
  if (data && data.numFound) {
    total = Number(data.numFound);
  }

  return {
    total: total,
    dados: dados,
  };
}

// Busca o nome de cada autor (até 5 autores) na Open Library
async function resolverNomesAutores(edition, work) {
  let refs = [];
  if (edition && Array.isArray(edition.authors) && edition.authors.length > 0) {
    refs = edition.authors;
  } else if (work && Array.isArray(work.authors)) {
    for (let i = 0; i < work.authors.length; i++) {
      if (work.authors[i].author) {
        refs.push(work.authors[i].author);
      } else {
        refs.push(work.authors[i]);
      }
    }
  }

  const nomes = [];
  const vistos = [];

  for (let i = 0; i < refs.length && i < 5; i++) {
    const ref = refs[i];
    if (!ref || !ref.key) {
      continue;
    }

    const autorData = await fetchJson(OPEN_LIBRARY_BASE + ref.key + '.json');
    if (!autorData || typeof autorData.name !== 'string') {
      continue;
    }

    const nome = autorData.name.trim();
    if (nome === '' || vistos.includes(nome.toLowerCase())) {
      continue;
    }

    vistos.push(nome.toLowerCase());
    nomes.push(nome);
  }

  return nomes;
}

// Serviço composto 2: importa um livro pelo ISBN da Open Library e guarda tudo numa transação
async function importarPorIsbn(isbnRaw) {
  const isbn = normalizarIsbn(isbnRaw);

  // 1. Verificar se o livro já existe localmente
  const [existentes] = await pool.query('SELECT id_livro FROM livros WHERE isbn = ?', [isbn]);
  if (existentes.length > 0) {
    throw criarErro(409, 'Já existe um livro com este ISBN na base de dados.');
  }

  // 2. Buscar dados da edição e da obra na Open Library
  const edition = await fetchJson(OPEN_LIBRARY_BASE + '/isbn/' + isbn + '.json');
  if (!edition) {
    throw criarErro(404, 'Livro não encontrado na Open Library para este ISBN.');
  }

  let work = null;
  if (edition.works && edition.works.length > 0 && edition.works[0].key) {
    work = await fetchJson(OPEN_LIBRARY_BASE + edition.works[0].key + '.json');
  }

  let titulo = '';
  if (edition.title) {
    titulo = String(edition.title).trim();
  } else if (work && work.title) {
    titulo = String(work.title).trim();
  }
  if (titulo === '') {
    throw criarErro(502, 'A Open Library não devolveu o título deste livro.');
  }

  let anoPublicacao = extrairAno(edition.publish_date);
  if (!anoPublicacao && work) {
    anoPublicacao = extrairAno(work.first_publish_date);
  }

  let numPaginas = null;
  if (Number.isInteger(edition.number_of_pages) && edition.number_of_pages > 0) {
    numPaginas = edition.number_of_pages;
  }

  let sinopse = extrairTextoDescricao(edition.description);
  if (!sinopse && work) {
    sinopse = extrairTextoDescricao(work.description);
  }

  const capaUrl = 'https://covers.openlibrary.org/b/isbn/' + isbn + '-L.jpg';
  const nomesAutores = await resolverNomesAutores(edition, work);

  let subjects = [];
  if (Array.isArray(edition.subjects)) {
    subjects = subjects.concat(edition.subjects);
  }
  if (work && Array.isArray(work.subjects)) {
    subjects = subjects.concat(work.subjects);
  }
  const nomesGeneros = limparGeneros(subjects);

  // 3. Guardar livro, autores e géneros numa transação MySQL
  const conn = await pool.getConnection();
  let idLivro = null;

  try {
    await conn.beginTransaction();

    const [resLivro] = await conn.query(
      `INSERT INTO livros (titulo, isbn, ano_publicacao, sinopse, num_paginas, capa_url)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [titulo, isbn, anoPublicacao, sinopse, numPaginas, capaUrl]
    );
    idLivro = resLivro.insertId;

    // Guardar ou reutilizar cada autor
    for (let i = 0; i < nomesAutores.length; i++) {
      const nomeAutor = nomesAutores[i];
      const [autoresRows] = await conn.query(
        'SELECT id_autor FROM autores WHERE nome = ? LIMIT 1',
        [nomeAutor]
      );

      let idAutor;
      if (autoresRows.length > 0) {
        idAutor = autoresRows[0].id_autor;
      } else {
        const [resAutor] = await conn.query('INSERT INTO autores (nome) VALUES (?)', [nomeAutor]);
        idAutor = resAutor.insertId;
      }

      await conn.query(
        'INSERT IGNORE INTO livro_autor (id_livro, id_autor) VALUES (?, ?)',
        [idLivro, idAutor]
      );
    }

    // Guardar ou reutilizar cada género
    for (let i = 0; i < nomesGeneros.length; i++) {
      const nomeGenero = nomesGeneros[i];
      const [generosRows] = await conn.query(
        'SELECT id_genero FROM generos WHERE nome = ? LIMIT 1',
        [nomeGenero]
      );

      let idGenero;
      if (generosRows.length > 0) {
        idGenero = generosRows[0].id_genero;
      } else {
        const [resGenero] = await conn.query('INSERT INTO generos (nome) VALUES (?)', [nomeGenero]);
        idGenero = resGenero.insertId;
      }

      await conn.query(
        'INSERT IGNORE INTO livro_genero (id_livro, id_genero) VALUES (?, ?)',
        [idLivro, idGenero]
      );
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY') {
      throw criarErro(409, 'Já existe um livro com este ISBN na base de dados.');
    }
    throw err;
  } finally {
    conn.release();
  }

  return livroService.obterPorId(idLivro);
}

module.exports = {
  normalizarIsbn,
  pesquisarExterno,
  importarPorIsbn,
};
