const { pool } = require('../config/db');
const { criarErro } = require('../middlewares/erros');
const { lerId } = require('../utils/paginacao');

// Verifica se a estante é uma das 3 estantes padrão
function ehEstantePadrao(tipo) {
  if (tipo === 'quero_ler' || tipo === 'a_ler' || tipo === 'lido') {
    return true;
  }
  return false;
}

// Valida o nome de uma estante personalizada
function validarNomeEstante(body) {
  if (!body) {
    body = {};
  }

  let nome = '';
  if (typeof body.nome === 'string') {
    nome = body.nome.trim();
  }

  if (nome.length < 2 || nome.length > 100) {
    throw criarErro(400, 'O nome da estante deve ter entre 2 e 100 caracteres.');
  }

  return nome;
}

// Busca uma estante e garante que pertence ao utilizador autenticado
async function obterEstanteDoUtilizador(idEstante, idUtilizador) {
  const [linhas] = await pool.query(
    'SELECT id_estante, id_utilizador, nome, tipo FROM estantes WHERE id_estante = ? AND id_utilizador = ?',
    [idEstante, idUtilizador]
  );

  if (linhas.length === 0) {
    throw criarErro(404, 'Estante não encontrada.');
  }

  return linhas[0];
}

// Lista todas as estantes do utilizador com os livros que estão dentro de cada uma
async function listarDoUtilizador(idUtilizador) {
  const [estantes] = await pool.query(
    `SELECT id_estante, nome, tipo
     FROM estantes
     WHERE id_utilizador = ?
     ORDER BY
       CASE tipo
         WHEN 'quero_ler' THEN 1
         WHEN 'a_ler' THEN 2
         WHEN 'lido' THEN 3
         ELSE 4
       END,
       nome ASC`,
    [idUtilizador]
  );

  if (estantes.length === 0) {
    return { dados: [] };
  }

  const idsEstantes = [];
  for (let i = 0; i < estantes.length; i++) {
    idsEstantes.push(estantes[i].id_estante);
  }

  const [livrosRows] = await pool.query(
    `SELECT el.id_estante, l.id_livro, l.titulo, l.isbn, l.ano_publicacao,
            l.num_paginas, l.capa_url, el.data_adicao
     FROM estante_livro el
     INNER JOIN livros l ON l.id_livro = el.id_livro
     WHERE el.id_estante IN (?)
     ORDER BY el.data_adicao DESC`,
    [idsEstantes]
  );

  // Juntar os livros correspondentes a cada estante
  const dados = [];
  for (let i = 0; i < estantes.length; i++) {
    const estante = estantes[i];
    const livrosDaEstante = [];

    for (let j = 0; j < livrosRows.length; j++) {
      const linha = livrosRows[j];
      if (linha.id_estante === estante.id_estante) {
        livrosDaEstante.push({
          id_livro: linha.id_livro,
          titulo: linha.titulo,
          isbn: linha.isbn,
          ano_publicacao: linha.ano_publicacao,
          num_paginas: linha.num_paginas,
          capa_url: linha.capa_url,
          data_adicao: linha.data_adicao,
        });
      }
    }

    dados.push({
      id_estante: estante.id_estante,
      nome: estante.nome,
      tipo: estante.tipo,
      total_livros: livrosDaEstante.length,
      livros: livrosDaEstante,
    });
  }

  return { dados: dados };
}

async function criarPersonalizada(idUtilizador, body) {
  const nome = validarNomeEstante(body);

  const [resultado] = await pool.query(
    'INSERT INTO estantes (id_utilizador, nome, tipo) VALUES (?, ?, ?)',
    [idUtilizador, nome, 'personalizada']
  );

  return {
    id_estante: resultado.insertId,
    nome: nome,
    tipo: 'personalizada',
    total_livros: 0,
    livros: [],
  };
}

async function renomear(idEstanteRaw, idUtilizador, body) {
  const idEstante = lerId(idEstanteRaw, 'ID da estante');
  const nome = validarNomeEstante(body);
  const estante = await obterEstanteDoUtilizador(idEstante, idUtilizador);

  if (estante.tipo !== 'personalizada') {
    throw criarErro(400, 'Não é possível renomear uma estante padrão.');
  }

  await pool.query('UPDATE estantes SET nome = ? WHERE id_estante = ?', [nome, idEstante]);

  return {
    id_estante: idEstante,
    nome: nome,
    tipo: estante.tipo,
  };
}

async function remover(idEstanteRaw, idUtilizador) {
  const idEstante = lerId(idEstanteRaw, 'ID da estante');
  const estante = await obterEstanteDoUtilizador(idEstante, idUtilizador);

  if (estante.tipo !== 'personalizada') {
    throw criarErro(400, 'Não é possível apagar uma estante padrão.');
  }

  await pool.query('DELETE FROM estantes WHERE id_estante = ?', [idEstante]);
}

async function adicionarLivro(idEstanteRaw, idUtilizador, body) {
  if (!body) {
    body = {};
  }

  const idEstante = lerId(idEstanteRaw, 'ID da estante');
  const idLivro = lerId(body.id_livro, 'ID do livro');
  const estante = await obterEstanteDoUtilizador(idEstante, idUtilizador);

  // Confirmar que o livro existe
  const [livros] = await pool.query('SELECT id_livro FROM livros WHERE id_livro = ?', [idLivro]);
  if (livros.length === 0) {
    throw criarErro(404, 'Livro não encontrado.');
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Um livro só pode estar numa das 3 estantes padrão ao mesmo tempo
    if (ehEstantePadrao(estante.tipo)) {
      const [padraoRows] = await conn.query(
        `SELECT id_estante FROM estantes
         WHERE id_utilizador = ? AND tipo IN ('quero_ler', 'a_ler', 'lido')`,
        [idUtilizador]
      );

      for (let i = 0; i < padraoRows.length; i++) {
        const outroId = padraoRows[i].id_estante;
        if (outroId !== idEstante) {
          await conn.query(
            'DELETE FROM estante_livro WHERE id_estante = ? AND id_livro = ?',
            [outroId, idLivro]
          );
        }
      }
    }

    await conn.query(
      'INSERT IGNORE INTO estante_livro (id_estante, id_livro) VALUES (?, ?)',
      [idEstante, idLivro]
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  return {
    id_estante: idEstante,
    id_livro: idLivro,
    tipo: estante.tipo,
  };
}

async function removerLivro(idEstanteRaw, idLivroRaw, idUtilizador) {
  const idEstante = lerId(idEstanteRaw, 'ID da estante');
  const idLivro = lerId(idLivroRaw, 'ID do livro');
  await obterEstanteDoUtilizador(idEstante, idUtilizador);

  const [resultado] = await pool.query(
    'DELETE FROM estante_livro WHERE id_estante = ? AND id_livro = ?',
    [idEstante, idLivro]
  );

  if (resultado.affectedRows === 0) {
    throw criarErro(404, 'Livro não encontrado nesta estante.');
  }
}

// Extra 1: estatísticas pessoais de leitura do utilizador
async function obterEstatisticas(idUtilizador) {
  const [contagens] = await pool.query(
    `SELECT e.tipo, COUNT(el.id_livro) AS total, COALESCE(SUM(l.num_paginas), 0) AS paginas
     FROM estantes e
     LEFT JOIN estante_livro el ON el.id_estante = e.id_estante
     LEFT JOIN livros l ON l.id_livro = el.id_livro
     WHERE e.id_utilizador = ? AND e.tipo IN ('quero_ler', 'a_ler', 'lido')
     GROUP BY e.tipo`,
    [idUtilizador]
  );

  const stats = {
    quero_ler: 0,
    a_ler: 0,
    lido: 0,
    paginas_lidas: 0,
  };

  for (let i = 0; i < contagens.length; i++) {
    const linha = contagens[i];
    if (linha.tipo === 'quero_ler') {
      stats.quero_ler = Number(linha.total);
    } else if (linha.tipo === 'a_ler') {
      stats.a_ler = Number(linha.total);
    } else if (linha.tipo === 'lido') {
      stats.lido = Number(linha.total);
      stats.paginas_lidas = Number(linha.paginas);
    }
  }

  const [criticasRows] = await pool.query(
    `SELECT COUNT(*) AS total_criticas,
            ROUND(COALESCE(AVG(classificacao), 0), 1) AS media_avaliacoes
     FROM criticas
     WHERE id_utilizador = ?`,
    [idUtilizador]
  );

  const [generosTop] = await pool.query(
    `SELECT g.nome, COUNT(*) AS total
     FROM estantes e
     INNER JOIN estante_livro el ON el.id_estante = e.id_estante
     INNER JOIN livro_genero lg ON lg.id_livro = el.id_livro
     INNER JOIN generos g ON g.id_genero = lg.id_genero
     WHERE e.id_utilizador = ? AND e.tipo = 'lido'
     GROUP BY g.id_genero, g.nome
     ORDER BY total DESC, g.nome ASC
     LIMIT 1`,
    [idUtilizador]
  );

  let generoFavorito = null;
  if (generosTop.length > 0) {
    generoFavorito = generosTop[0].nome;
  }

  return {
    quero_ler: stats.quero_ler,
    a_ler: stats.a_ler,
    lido: stats.lido,
    paginas_lidas: stats.paginas_lidas,
    total_criticas: Number(criticasRows[0].total_criticas),
    media_avaliacoes: Number(criticasRows[0].media_avaliacoes),
    genero_favorito: generoFavorito,
  };
}

// Extra 2: recomenda até 6 livros com base nos géneros dos livros já lidos ou bem avaliados
async function obterRecomendacoes(idUtilizador) {
  // 1. Descobrir os livros que o utilizador já leu ou avaliou com 4 ou 5 estrelas
  const [lidosRows] = await pool.query(
    `SELECT el.id_livro
     FROM estante_livro el
     INNER JOIN estantes e ON e.id_estante = el.id_estante
     WHERE e.id_utilizador = ? AND e.tipo = 'lido'`,
    [idUtilizador]
  );

  const [criticasRows] = await pool.query(
    'SELECT id_livro, classificacao FROM criticas WHERE id_utilizador = ?',
    [idUtilizador]
  );

  const idsJaVistos = [];
  const idsPreferidos = [];

  for (let i = 0; i < lidosRows.length; i++) {
    const id = lidosRows[i].id_livro;
    if (!idsJaVistos.includes(id)) {
      idsJaVistos.push(id);
    }
    if (!idsPreferidos.includes(id)) {
      idsPreferidos.push(id);
    }
  }

  for (let i = 0; i < criticasRows.length; i++) {
    const id = criticasRows[i].id_livro;
    if (!idsJaVistos.includes(id)) {
      idsJaVistos.push(id);
    }
    if (criticasRows[i].classificacao >= 4 && !idsPreferidos.includes(id)) {
      idsPreferidos.push(id);
    }
  }

  // 2. Procurar os géneros desses livros preferidos
  const idsGeneros = [];
  if (idsPreferidos.length > 0) {
    const [generosRows] = await pool.query(
      'SELECT DISTINCT id_genero FROM livro_genero WHERE id_livro IN (?)',
      [idsPreferidos]
    );
    for (let i = 0; i < generosRows.length; i++) {
      idsGeneros.push(generosRows[i].id_genero);
    }
  }

  // 3. Buscar até 6 livros recomendados
  let linhas = [];
  let baseadoEmGeneros = false;

  if (idsGeneros.length > 0) {
    let sql =
      `SELECT l.id_livro, l.titulo, l.isbn, l.ano_publicacao, l.num_paginas, l.capa_url,
              ROUND(COALESCE(AVG(c.classificacao), 0), 1) AS classificacao_media,
              COUNT(DISTINCT c.id_critica) AS total_criticas
       FROM livros l
       INNER JOIN livro_genero lg ON lg.id_livro = l.id_livro
       LEFT JOIN criticas c ON c.id_livro = l.id_livro
       WHERE lg.id_genero IN (?)`;
    const params = [idsGeneros];

    if (idsJaVistos.length > 0) {
      sql = sql + ' AND l.id_livro NOT IN (?)';
      params.push(idsJaVistos);
    }

    sql =
      sql +
      ` GROUP BY l.id_livro, l.titulo, l.isbn, l.ano_publicacao, l.num_paginas, l.capa_url
        ORDER BY classificacao_media DESC, total_criticas DESC, l.titulo ASC
        LIMIT 6`;

    const [resultado] = await pool.query(sql, params);
    linhas = resultado;
    if (linhas.length > 0) {
      baseadoEmGeneros = true;
    }
  }

  // Se o utilizador ainda não tiver histórico, sugerimos os melhores do catálogo
  if (linhas.length === 0) {
    const [resultado] = await pool.query(
      `SELECT l.id_livro, l.titulo, l.isbn, l.ano_publicacao, l.num_paginas, l.capa_url,
              ROUND(COALESCE(AVG(c.classificacao), 0), 1) AS classificacao_media,
              COUNT(DISTINCT c.id_critica) AS total_criticas
       FROM livros l
       LEFT JOIN criticas c ON c.id_livro = l.id_livro
       GROUP BY l.id_livro, l.titulo, l.isbn, l.ano_publicacao, l.num_paginas, l.capa_url
       ORDER BY classificacao_media DESC, total_criticas DESC, l.titulo ASC
       LIMIT 6`
    );
    linhas = resultado;
  }

  const dados = [];
  for (let i = 0; i < linhas.length; i++) {
    const livro = linhas[i];
    dados.push({
      id_livro: livro.id_livro,
      titulo: livro.titulo,
      isbn: livro.isbn,
      ano_publicacao: livro.ano_publicacao,
      num_paginas: livro.num_paginas,
      capa_url: livro.capa_url,
      classificacao_media: Number(livro.classificacao_media),
      total_criticas: Number(livro.total_criticas),
    });
  }

  return {
    baseado_em_generos: baseadoEmGeneros,
    dados: dados,
  };
}

module.exports = {
  listarDoUtilizador,
  criarPersonalizada,
  renomear,
  remover,
  adicionarLivro,
  removerLivro,
  obterEstatisticas,
  obterRecomendacoes,
};
