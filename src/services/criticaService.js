const { pool } = require('../config/db');
const { criarErro } = require('../middlewares/erros');
const { lerId, lerPaginacao, formatarPaginacao } = require('../utils/paginacao');

// Valida a nota (1 a 5) e limpa o texto opcional da crítica
function validarCritica(dados) {
  if (!dados) {
    dados = {};
  }

  const nota = Number(dados.classificacao);
  if (!Number.isInteger(nota) || nota < 1 || nota > 5) {
    throw criarErro(400, 'A classificação deve ser um inteiro entre 1 e 5.');
  }

  let texto = null;
  if (typeof dados.texto === 'string' && dados.texto.trim() !== '') {
    texto = dados.texto.trim();
  }

  return {
    classificacao: nota,
    texto: texto,
  };
}

// Calcula a média das classificações e o total de críticas de um livro
async function resumoLivro(idLivro) {
  const [linhas] = await pool.query(
    `SELECT ROUND(COALESCE(AVG(classificacao), 0), 1) AS classificacao_media,
            COUNT(*) AS total_criticas
     FROM criticas
     WHERE id_livro = ?`,
    [idLivro]
  );

  return {
    classificacao_media: Number(linhas[0].classificacao_media),
    total_criticas: Number(linhas[0].total_criticas),
  };
}

// Confirma se o livro existe na base de dados
async function garantirLivroExiste(idLivro) {
  const [linhas] = await pool.query('SELECT id_livro FROM livros WHERE id_livro = ?', [idLivro]);
  if (linhas.length === 0) {
    throw criarErro(404, 'Livro não encontrado.');
  }
}

async function listar(query) {
  if (!query) {
    query = {};
  }

  const pag = lerPaginacao(query);
  const condicoes = [];
  const params = [];

  // Aceita ?id_livro= ou ?livro=
  let filtroLivro = query.id_livro;
  if (filtroLivro === undefined) {
    filtroLivro = query.livro;
  }

  if (filtroLivro !== undefined && filtroLivro !== '') {
    condicoes.push('c.id_livro = ?');
    params.push(lerId(filtroLivro, 'ID do livro'));
  }

  if (query.id_utilizador !== undefined && query.id_utilizador !== '') {
    condicoes.push('c.id_utilizador = ?');
    params.push(lerId(query.id_utilizador, 'ID do utilizador'));
  }

  let whereSql = '';
  if (condicoes.length > 0) {
    whereSql = 'WHERE ' + condicoes.join(' AND ');
  }

  // 1. Contar total de críticas
  const [linhasTotal] = await pool.query(
    'SELECT COUNT(*) AS total FROM criticas c ' + whereSql,
    params
  );
  const total = linhasTotal[0].total;

  // 2. Ir buscar a página de críticas com o nome do utilizador e do livro
  const paramsLista = params.concat([pag.limit, pag.offset]);
  const [dados] = await pool.query(
    `SELECT c.id_critica, c.id_utilizador, u.nome AS nome_utilizador,
            c.id_livro, l.titulo AS titulo_livro, l.capa_url,
            c.classificacao, c.texto, c.data_criacao
     FROM criticas c
     INNER JOIN utilizadores u ON u.id_utilizador = c.id_utilizador
     INNER JOIN livros l ON l.id_livro = c.id_livro
     ${whereSql}
     ORDER BY c.data_criacao DESC
     LIMIT ? OFFSET ?`,
    paramsLista
  );

  return {
    dados: dados,
    paginacao: formatarPaginacao(total, pag.page, pag.limit),
  };
}

async function listarPorLivro(idLivroRaw, query) {
  const idLivro = lerId(idLivroRaw, 'ID do livro');
  await garantirLivroExiste(idLivro);

  const resumo = await resumoLivro(idLivro);

  let filtros = { id_livro: idLivro };
  if (query) {
    filtros = {
      id_livro: idLivro,
      page: query.page,
      limit: query.limit,
    };
  }

  const listagem = await listar(filtros);

  return {
    classificacao_media: resumo.classificacao_media,
    total_criticas: resumo.total_criticas,
    dados: listagem.dados,
    paginacao: listagem.paginacao,
  };
}

async function criar(idUtilizador, body) {
  if (!body) {
    body = {};
  }

  const idLivro = lerId(body.id_livro, 'ID do livro');
  const dados = validarCritica(body);
  await garantirLivroExiste(idLivro);

  let idCritica = null;
  try {
    const [resultado] = await pool.query(
      'INSERT INTO criticas (id_utilizador, id_livro, classificacao, texto) VALUES (?, ?, ?, ?)',
      [idUtilizador, idLivro, dados.classificacao, dados.texto]
    );
    idCritica = resultado.insertId;
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      throw criarErro(409, 'Já escreveste uma crítica para este livro. Podes editá-la.');
    }
    throw err;
  }

  const resumo = await resumoLivro(idLivro);

  return {
    id_critica: idCritica,
    id_utilizador: idUtilizador,
    id_livro: idLivro,
    classificacao: dados.classificacao,
    texto: dados.texto,
    classificacao_media: resumo.classificacao_media,
    total_criticas: resumo.total_criticas,
  };
}

async function atualizar(idCriticaRaw, utilizador, body) {
  const idCritica = lerId(idCriticaRaw, 'ID da crítica');
  const dados = validarCritica(body);

  // 1. Procurar a crítica
  const [linhas] = await pool.query(
    'SELECT id_critica, id_utilizador, id_livro FROM criticas WHERE id_critica = ?',
    [idCritica]
  );
  if (linhas.length === 0) {
    throw criarErro(404, 'Crítica não encontrada.');
  }

  const critica = linhas[0];

  // 2. Só o dono da crítica ou um administrador pode editar
  const ehDono = critica.id_utilizador === utilizador.id;
  const ehAdmin = utilizador.perfil === 'administrador';
  if (!ehDono && !ehAdmin) {
    throw criarErro(403, 'Não tens permissão para editar esta crítica.');
  }

  // 3. Guardar alterações e recalcular a média do livro
  await pool.query(
    'UPDATE criticas SET classificacao = ?, texto = ? WHERE id_critica = ?',
    [dados.classificacao, dados.texto, idCritica]
  );

  const resumo = await resumoLivro(critica.id_livro);

  return {
    id_critica: idCritica,
    id_utilizador: critica.id_utilizador,
    id_livro: critica.id_livro,
    classificacao: dados.classificacao,
    texto: dados.texto,
    classificacao_media: resumo.classificacao_media,
    total_criticas: resumo.total_criticas,
  };
}

async function remover(idCriticaRaw, utilizador) {
  const idCritica = lerId(idCriticaRaw, 'ID da crítica');

  const [linhas] = await pool.query(
    'SELECT id_critica, id_utilizador FROM criticas WHERE id_critica = ?',
    [idCritica]
  );
  if (linhas.length === 0) {
    throw criarErro(404, 'Crítica não encontrada.');
  }

  const ehDono = linhas[0].id_utilizador === utilizador.id;
  const ehAdmin = utilizador.perfil === 'administrador';
  if (!ehDono && !ehAdmin) {
    throw criarErro(403, 'Não tens permissão para apagar esta crítica.');
  }

  await pool.query('DELETE FROM criticas WHERE id_critica = ?', [idCritica]);
}

module.exports = {
  listar,
  listarPorLivro,
  criar,
  atualizar,
  remover,
};
