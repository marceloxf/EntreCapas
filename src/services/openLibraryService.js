const { pool } = require('../config/db');
const { criarErro } = require('../middlewares/erros');
const livroService = require('./livroService');

const OPEN_LIBRARY_BASE = 'https://openlibrary.org';

function normalizarIsbn(valor) {
  const limpo = typeof valor === 'string' ? valor.replace(/[\s-]/g, '').toUpperCase() : '';
  if (!/^(?:\d{9}[\dX]|\d{13})$/.test(limpo)) {
    throw criarErro(400, 'ISBN inválido. Indica 10 ou 13 dígitos.');
  }
  return limpo;
}

async function fetchJson(url) {
  let resposta;
  try {
    resposta = await fetch(url, {
      headers: { 'User-Agent': 'EntreCapas-PIS/1.0' },
    });
  } catch {
    throw criarErro(502, 'Não foi possível contactar a Open Library API.');
  }

  if (resposta.status === 404) return null;
  if (!resposta.ok) {
    throw criarErro(502, 'Não foi possível contactar a Open Library API.');
  }
  return resposta.json();
}

function extrairTextoDescricao(desc) {
  if (typeof desc === 'string' && desc.trim()) return desc.trim();
  if (desc && typeof desc.value === 'string' && desc.value.trim()) return desc.value.trim();
  return null;
}

function extrairAno(texto) {
  const match = String(texto || '').match(/\b(1\d{3}|20\d{2})\b/);
  return match ? Number(match[1]) : null;
}

function escolherIsbn(lista) {
  if (!Array.isArray(lista)) return null;
  const limpos = lista
    .map((item) => String(item).replace(/[\s-]/g, '').toUpperCase())
    .filter((item) => /^(?:\d{9}[\dX]|\d{13})$/.test(item));
  // Preferimos ISBN-13 quando estiver disponível.
  return limpos.find((item) => item.length === 13) || limpos[0] || null;
}

function limparGeneros(subjects) {
  if (!Array.isArray(subjects)) return [];
  const unicos = [];
  const vistos = new Set();
  for (const s of subjects) {
    const nome = typeof s === 'string' ? s.trim() : '';
    if (!nome || nome.length > 80) continue;
    const chave = nome.toLowerCase();
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    unicos.push(nome);
    if (unicos.length >= 3) break;
  }
  return unicos;
}

// Serviço composto 1: pesquisa na Open Library e cruza com os ISBNs já existentes na BD local.
async function pesquisarExterno(query = {}) {
  const termo = typeof query.q === 'string' ? query.q.trim() : '';
  if (termo.length < 2) {
    throw criarErro(400, 'Indica pelo menos 2 caracteres para pesquisar.');
  }

  const limitRaw = query.limit === undefined ? 10 : Number(query.limit);
  const limit = Number.isInteger(limitRaw) && limitRaw >= 1 ? Math.min(limitRaw, 20) : 10;

  const params = new URLSearchParams({
    q: termo,
    limit: String(limit),
    fields: 'title,author_name,first_publish_year,isbn,number_of_pages_median,cover_i,subject',
  });
  const data = await fetchJson(`${OPEN_LIBRARY_BASE}/search.json?${params.toString()}`);
  const docs = (data && Array.isArray(data.docs) ? data.docs : []);

  const resultados = docs.map((doc) => {
    const isbn = escolherIsbn(doc.isbn);
    let capaUrl = null;
    if (isbn) {
      capaUrl = `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg`;
    } else if (doc.cover_i) {
      capaUrl = `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`;
    }

    return {
      titulo: doc.title || 'Sem título',
      autores: Array.isArray(doc.author_name) ? doc.author_name.slice(0, 5) : [],
      isbn,
      ano_publicacao: doc.first_publish_year || null,
      num_paginas: doc.number_of_pages_median || null,
      capa_url: capaUrl,
      generos: limparGeneros(doc.subject),
    };
  });

  const isbns = [...new Set(resultados.map((r) => r.isbn).filter(Boolean))];
  const mapaLocais = new Map();
  if (isbns.length > 0) {
    const [locais] = await pool.query(
      'SELECT id_livro, isbn FROM livros WHERE isbn IN (?)',
      [isbns]
    );
    for (const row of locais) {
      mapaLocais.set(row.isbn, row.id_livro);
    }
  }

  const dados = resultados.map((item) => ({
    ...item,
    ja_existe_local: item.isbn ? mapaLocais.has(item.isbn) : false,
    id_livro_local: item.isbn ? mapaLocais.get(item.isbn) || null : null,
  }));

  return { total: Number((data && data.numFound) || dados.length), dados };
}

async function resolverNomesAutores(edition, work) {
  const refs = Array.isArray(edition.authors) && edition.authors.length > 0
    ? edition.authors
    : Array.isArray(work && work.authors)
      ? work.authors.map((a) => a.author || a)
      : [];

  const nomes = [];
  const vistos = new Set();
  for (const ref of refs.slice(0, 5)) {
    const key = ref && ref.key;
    if (!key) continue;
    const autorData = await fetchJson(`${OPEN_LIBRARY_BASE}${key}.json`);
    const nome = autorData && typeof autorData.name === 'string' ? autorData.name.trim() : '';
    if (!nome) continue;
    const chave = nome.toLowerCase();
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    nomes.push(nome);
  }
  return nomes;
}

// Serviço composto 2: vai à Open Library pelo ISBN e guarda livro, autores e géneros numa transação.
async function importarPorIsbn(isbnRaw) {
  const isbn = normalizarIsbn(isbnRaw);

  const [existentes] = await pool.query('SELECT id_livro FROM livros WHERE isbn = ?', [isbn]);
  if (existentes.length > 0) {
    throw criarErro(409, 'Já existe um livro com este ISBN na base de dados.');
  }

  const edition = await fetchJson(`${OPEN_LIBRARY_BASE}/isbn/${isbn}.json`);
  if (!edition) {
    throw criarErro(404, 'Livro não encontrado na Open Library para este ISBN.');
  }

  const workKey = edition.works && edition.works[0] && edition.works[0].key;
  const work = workKey ? await fetchJson(`${OPEN_LIBRARY_BASE}${workKey}.json`) : null;

  const titulo = String(edition.title || (work && work.title) || '').trim();
  if (!titulo) {
    throw criarErro(502, 'A Open Library não devolveu o título deste livro.');
  }

  const anoPublicacao =
    extrairAno(edition.publish_date) ||
    extrairAno(work && work.first_publish_date) ||
    null;
  const numPaginas = Number.isInteger(edition.number_of_pages) && edition.number_of_pages > 0
    ? edition.number_of_pages
    : null;
  const sinopse =
    extrairTextoDescricao(edition.description) ||
    extrairTextoDescricao(work && work.description) ||
    null;
  const capaUrl = `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg`;
  const nomesAutores = await resolverNomesAutores(edition, work);
  const nomesGeneros = limparGeneros((edition.subjects || []).concat((work && work.subjects) || []));

  const conn = await pool.getConnection();
  let idLivro;

  try {
    await conn.beginTransaction();
    const [resLivro] = await conn.query(
      `INSERT INTO livros (titulo, isbn, ano_publicacao, sinopse, num_paginas, capa_url)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [titulo, isbn, anoPublicacao, sinopse, numPaginas, capaUrl]
    );
    idLivro = resLivro.insertId;

    for (const nomeAutor of nomesAutores) {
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
      await conn.query('INSERT IGNORE INTO livro_autor (id_livro, id_autor) VALUES (?, ?)', [
        idLivro,
        idAutor,
      ]);
    }

    for (const nomeGenero of nomesGeneros) {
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
      await conn.query('INSERT IGNORE INTO livro_genero (id_livro, id_genero) VALUES (?, ?)', [
        idLivro,
        idGenero,
      ]);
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

module.exports = { normalizarIsbn, pesquisarExterno, importarPorIsbn };
