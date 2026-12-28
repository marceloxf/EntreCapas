const { pool } = require('../config/db');
const { criarErro } = require('../middlewares/erros');
const { lerId, lerPaginacao, formatarPaginacao } = require('../utils/paginacao');

// Converte uma data recebida em texto para o formato DATETIME do MySQL (YYYY-MM-DD HH:MM:SS)
function formatarDataMySQL(valor) {
  if (!valor) {
    throw criarErro(400, 'A data e hora da sessão são obrigatórias.');
  }

  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) {
    throw criarErro(400, 'Data e hora inválidas.');
  }

  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  const hora = String(data.getHours()).padStart(2, '0');
  const minuto = String(data.getMinutes()).padStart(2, '0');
  const segundo = String(data.getSeconds()).padStart(2, '0');

  return ano + '-' + mes + '-' + dia + ' ' + hora + ':' + minuto + ':' + segundo;
}

// Confirma se o livro existe na base de dados
async function garantirLivroExiste(idLivro) {
  const [linhas] = await pool.query('SELECT id_livro FROM livros WHERE id_livro = ?', [idLivro]);
  if (linhas.length === 0) {
    throw criarErro(404, 'Livro não encontrado.');
  }
}

// Busca os dados básicos de um clube ou lança erro 404
async function garantirClubeExiste(idClube) {
  const [linhas] = await pool.query(
    'SELECT id_clube, nome, descricao, id_criador, id_livro_atual, data_criacao FROM clubes WHERE id_clube = ?',
    [idClube]
  );
  if (linhas.length === 0) {
    throw criarErro(404, 'Clube não encontrado.');
  }
  return linhas[0];
}

// Devolve a linha da tabela clube_membros se o utilizador pertencer ao clube, ou null
async function obterMembro(idClube, idUtilizador) {
  const [linhas] = await pool.query(
    'SELECT id_clube, id_utilizador, cargo, data_adesao FROM clube_membros WHERE id_clube = ? AND id_utilizador = ?',
    [idClube, idUtilizador]
  );
  if (linhas.length === 0) {
    return null;
  }
  return linhas[0];
}

// Só o criador, moderador do clube ou administrador global pode gerir o clube
async function garantirGestorDoClube(clube, utilizador) {
  if (clube.id_criador === utilizador.id) {
    return;
  }
  if (utilizador.perfil === 'administrador') {
    return;
  }

  const membro = await obterMembro(clube.id_clube, utilizador.id);
  if (membro && (membro.cargo === 'criador' || membro.cargo === 'moderador')) {
    return;
  }

  throw criarErro(403, 'Apenas o criador, moderador ou administrador pode gerir este clube.');
}

// Valida os campos principais de um clube (nome, descrição e livro atual opcional)
async function validarDadosClube(body) {
  if (!body) {
    body = {};
  }

  let nome = '';
  if (typeof body.nome === 'string') {
    nome = body.nome.trim();
  }
  if (nome.length < 2 || nome.length > 150) {
    throw criarErro(400, 'O nome do clube deve ter entre 2 e 150 caracteres.');
  }

  let descricao = null;
  if (typeof body.descricao === 'string' && body.descricao.trim() !== '') {
    descricao = body.descricao.trim();
  }

  let idLivroAtual = null;
  if (body.id_livro_atual !== undefined && body.id_livro_atual !== null && body.id_livro_atual !== '') {
    idLivroAtual = lerId(body.id_livro_atual, 'ID do livro');
    await garantirLivroExiste(idLivroAtual);
  }

  return {
    nome: nome,
    descricao: descricao,
    id_livro_atual: idLivroAtual,
  };
}

// Lista todos os clubes com pesquisa e paginação
async function listar(query) {
  if (!query) {
    query = {};
  }

  const pag = lerPaginacao(query);

  let termo = '';
  if (typeof query.q === 'string') {
    termo = query.q.trim();
  }

  let whereSql = '';
  const params = [];
  if (termo !== '') {
    whereSql = 'WHERE c.nome LIKE ? OR c.descricao LIKE ?';
    params.push('%' + termo + '%', '%' + termo + '%');
  }

  // 1. Contar total de clubes
  const [linhasTotal] = await pool.query(
    'SELECT COUNT(*) AS total FROM clubes c ' + whereSql,
    params
  );
  const total = linhasTotal[0].total;

  // 2. Ir buscar a página de clubes com o nome do criador, livro atual e total de membros
  const paramsLista = params.concat([pag.limit, pag.offset]);
  const [linhas] = await pool.query(
    `SELECT c.id_clube, c.nome, c.descricao, c.id_criador, u.nome AS nome_criador,
            c.id_livro_atual, l.titulo AS titulo_livro_atual, l.capa_url AS capa_livro_atual,
            c.data_criacao, COUNT(cm.id_utilizador) AS total_membros
     FROM clubes c
     INNER JOIN utilizadores u ON u.id_utilizador = c.id_criador
     LEFT JOIN livros l ON l.id_livro = c.id_livro_atual
     LEFT JOIN clube_membros cm ON cm.id_clube = c.id_clube
     ${whereSql}
     GROUP BY c.id_clube, c.nome, c.descricao, c.id_criador, u.nome,
              c.id_livro_atual, l.titulo, l.capa_url, c.data_criacao
     ORDER BY c.data_criacao DESC
     LIMIT ? OFFSET ?`,
    paramsLista
  );

  const dados = [];
  for (let i = 0; i < linhas.length; i++) {
    const row = linhas[i];
    dados.push({
      id_clube: row.id_clube,
      nome: row.nome,
      descricao: row.descricao,
      id_criador: row.id_criador,
      nome_criador: row.nome_criador,
      id_livro_atual: row.id_livro_atual,
      titulo_livro_atual: row.titulo_livro_atual,
      capa_livro_atual: row.capa_livro_atual,
      data_criacao: row.data_criacao,
      total_membros: Number(row.total_membros),
    });
  }

  return {
    dados: dados,
    paginacao: formatarPaginacao(total, pag.page, pag.limit),
  };
}

// Devolve o detalhe completo de um clube (livro atual, membros e sessões)
async function obterPorId(idClubeRaw) {
  const idClube = lerId(idClubeRaw, 'ID do clube');

  const [linhas] = await pool.query(
    `SELECT c.id_clube, c.nome, c.descricao, c.id_criador, u.nome AS nome_criador,
            c.id_livro_atual, c.data_criacao,
            l.titulo AS livro_titulo, l.isbn AS livro_isbn, l.capa_url AS livro_capa_url
     FROM clubes c
     INNER JOIN utilizadores u ON u.id_utilizador = c.id_criador
     LEFT JOIN livros l ON l.id_livro = c.id_livro_atual
     WHERE c.id_clube = ?`,
    [idClube]
  );

  if (linhas.length === 0) {
    throw criarErro(404, 'Clube não encontrado.');
  }

  const row = linhas[0];

  let livroAtual = null;
  if (row.id_livro_atual) {
    livroAtual = {
      id_livro: row.id_livro_atual,
      titulo: row.livro_titulo,
      isbn: row.livro_isbn,
      capa_url: row.livro_capa_url,
    };
  }

  const [membros] = await pool.query(
    `SELECT cm.id_utilizador, u.nome, cm.cargo, cm.data_adesao
     FROM clube_membros cm
     INNER JOIN utilizadores u ON u.id_utilizador = cm.id_utilizador
     WHERE cm.id_clube = ?
     ORDER BY cm.data_adesao ASC`,
    [idClube]
  );

  const [sessoes] = await pool.query(
    `SELECT s.id_sessao, s.id_clube, s.id_livro, l.titulo AS titulo_livro, l.capa_url,
            s.titulo_sessao, s.data_hora, s.link_ou_local
     FROM sessoes_leitura s
     INNER JOIN livros l ON l.id_livro = s.id_livro
     WHERE s.id_clube = ?
     ORDER BY s.data_hora ASC`,
    [idClube]
  );

  return {
    id_clube: row.id_clube,
    nome: row.nome,
    descricao: row.descricao,
    id_criador: row.id_criador,
    nome_criador: row.nome_criador,
    id_livro_atual: row.id_livro_atual,
    livro_atual: livroAtual,
    data_criacao: row.data_criacao,
    total_membros: membros.length,
    membros: membros,
    sessoes: sessoes,
  };
}

// Cria um novo clube e adiciona o criador à tabela clube_membros
async function criar(idUtilizador, body) {
  const dados = await validarDadosClube(body);
  const conn = await pool.getConnection();
  let idClube = null;

  try {
    await conn.beginTransaction();

    const [resultado] = await conn.query(
      'INSERT INTO clubes (nome, descricao, id_criador, id_livro_atual) VALUES (?, ?, ?, ?)',
      [dados.nome, dados.descricao, idUtilizador, dados.id_livro_atual]
    );
    idClube = resultado.insertId;

    // O utilizador que cria o clube entra automaticamente com o cargo "criador"
    await conn.query(
      'INSERT INTO clube_membros (id_clube, id_utilizador, cargo) VALUES (?, ?, ?)',
      [idClube, idUtilizador, 'criador']
    );

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  return obterPorId(idClube);
}

async function atualizar(idClubeRaw, utilizador, body) {
  const idClube = lerId(idClubeRaw, 'ID do clube');
  const clube = await garantirClubeExiste(idClube);
  await garantirGestorDoClube(clube, utilizador);

  const dados = await validarDadosClube(body);

  await pool.query(
    'UPDATE clubes SET nome = ?, descricao = ?, id_livro_atual = ? WHERE id_clube = ?',
    [dados.nome, dados.descricao, dados.id_livro_atual, idClube]
  );

  return obterPorId(idClube);
}

// Define ou remove o livro atualmente em discussão no clube
async function definirLivroAtual(idClubeRaw, utilizador, body) {
  if (!body) {
    body = {};
  }

  const idClube = lerId(idClubeRaw, 'ID do clube');
  const clube = await garantirClubeExiste(idClube);
  await garantirGestorDoClube(clube, utilizador);

  let idLivro = null;
  if (body.id_livro !== undefined && body.id_livro !== null && body.id_livro !== '') {
    idLivro = lerId(body.id_livro, 'ID do livro');
    await garantirLivroExiste(idLivro);
  }

  await pool.query('UPDATE clubes SET id_livro_atual = ? WHERE id_clube = ?', [idLivro, idClube]);

  return obterPorId(idClube);
}

async function remover(idClubeRaw, utilizador) {
  const idClube = lerId(idClubeRaw, 'ID do clube');
  const clube = await garantirClubeExiste(idClube);
  await garantirGestorDoClube(clube, utilizador);

  await pool.query('DELETE FROM clubes WHERE id_clube = ?', [idClube]);
}

// Permite a um utilizador autenticado entrar num clube
async function aderir(idClubeRaw, idUtilizador) {
  const idClube = lerId(idClubeRaw, 'ID do clube');
  await garantirClubeExiste(idClube);

  const existente = await obterMembro(idClube, idUtilizador);
  if (existente) {
    throw criarErro(409, 'Já fazes parte deste clube.');
  }

  await pool.query(
    'INSERT INTO clube_membros (id_clube, id_utilizador, cargo) VALUES (?, ?, ?)',
    [idClube, idUtilizador, 'membro']
  );

  return {
    id_clube: idClube,
    id_utilizador: idUtilizador,
    cargo: 'membro',
  };
}

// Permite sair de um clube (o criador não pode sair — pode apagar o clube)
async function sair(idClubeRaw, idUtilizador) {
  const idClube = lerId(idClubeRaw, 'ID do clube');
  const clube = await garantirClubeExiste(idClube);

  if (clube.id_criador === idUtilizador) {
    throw criarErro(400, 'O criador não pode sair do clube. Podes apagá-lo se quiseres.');
  }

  const [resultado] = await pool.query(
    'DELETE FROM clube_membros WHERE id_clube = ? AND id_utilizador = ?',
    [idClube, idUtilizador]
  );

  if (resultado.affectedRows === 0) {
    throw criarErro(404, 'Não fazes parte deste clube.');
  }
}

// Lista todas as sessões de leitura agendadas para um clube
async function listarSessoes(idClubeRaw) {
  const idClube = lerId(idClubeRaw, 'ID do clube');
  await garantirClubeExiste(idClube);

  const [dados] = await pool.query(
    `SELECT s.id_sessao, s.id_clube, s.id_livro, l.titulo AS titulo_livro, l.capa_url,
            s.titulo_sessao, s.data_hora, s.link_ou_local
     FROM sessoes_leitura s
     INNER JOIN livros l ON l.id_livro = s.id_livro
     WHERE s.id_clube = ?
     ORDER BY s.data_hora ASC`,
    [idClube]
  );

  return { dados: dados };
}

async function criarSessao(idClubeRaw, utilizador, body) {
  if (!body) {
    body = {};
  }

  const idClube = lerId(idClubeRaw, 'ID do clube');
  const clube = await garantirClubeExiste(idClube);
  await garantirGestorDoClube(clube, utilizador);

  let tituloSessao = '';
  if (typeof body.titulo_sessao === 'string') {
    tituloSessao = body.titulo_sessao.trim();
  }
  if (tituloSessao.length < 2 || tituloSessao.length > 160) {
    throw criarErro(400, 'O título da sessão deve ter entre 2 e 160 caracteres.');
  }

  const dataHora = formatarDataMySQL(body.data_hora);

  let linkOuLocal = null;
  if (typeof body.link_ou_local === 'string' && body.link_ou_local.trim() !== '') {
    linkOuLocal = body.link_ou_local.trim();
  }

  // Se não for enviado id_livro, usamos o livro atual do clube
  let idLivro = null;
  if (body.id_livro !== undefined && body.id_livro !== null && body.id_livro !== '') {
    idLivro = lerId(body.id_livro, 'ID do livro');
  } else if (clube.id_livro_atual) {
    idLivro = clube.id_livro_atual;
  } else {
    throw criarErro(400, 'Indica o livro da sessão ou define primeiro um livro atual no clube.');
  }

  await garantirLivroExiste(idLivro);

  const [resultado] = await pool.query(
    `INSERT INTO sessoes_leitura (id_clube, id_livro, titulo_sessao, data_hora, link_ou_local)
     VALUES (?, ?, ?, ?, ?)`,
    [idClube, idLivro, tituloSessao, dataHora, linkOuLocal]
  );

  return {
    id_sessao: resultado.insertId,
    id_clube: idClube,
    id_livro: idLivro,
    titulo_sessao: tituloSessao,
    data_hora: dataHora,
    link_ou_local: linkOuLocal,
  };
}

async function atualizarSessao(idClubeRaw, idSessaoRaw, utilizador, body) {
  if (!body) {
    body = {};
  }

  const idClube = lerId(idClubeRaw, 'ID do clube');
  const idSessao = lerId(idSessaoRaw, 'ID da sessão');
  const clube = await garantirClubeExiste(idClube);
  await garantirGestorDoClube(clube, utilizador);

  const [existentes] = await pool.query(
    'SELECT id_sessao, id_livro FROM sessoes_leitura WHERE id_sessao = ? AND id_clube = ?',
    [idSessao, idClube]
  );
  if (existentes.length === 0) {
    throw criarErro(404, 'Sessão de leitura não encontrada.');
  }

  let tituloSessao = '';
  if (typeof body.titulo_sessao === 'string') {
    tituloSessao = body.titulo_sessao.trim();
  }
  if (tituloSessao.length < 2 || tituloSessao.length > 160) {
    throw criarErro(400, 'O título da sessão deve ter entre 2 e 160 caracteres.');
  }

  const dataHora = formatarDataMySQL(body.data_hora);

  let linkOuLocal = null;
  if (typeof body.link_ou_local === 'string' && body.link_ou_local.trim() !== '') {
    linkOuLocal = body.link_ou_local.trim();
  }

  let idLivro = existentes[0].id_livro;
  if (body.id_livro !== undefined && body.id_livro !== null && body.id_livro !== '') {
    idLivro = lerId(body.id_livro, 'ID do livro');
    await garantirLivroExiste(idLivro);
  }

  await pool.query(
    `UPDATE sessoes_leitura
     SET id_livro = ?, titulo_sessao = ?, data_hora = ?, link_ou_local = ?
     WHERE id_sessao = ? AND id_clube = ?`,
    [idLivro, tituloSessao, dataHora, linkOuLocal, idSessao, idClube]
  );

  return {
    id_sessao: idSessao,
    id_clube: idClube,
    id_livro: idLivro,
    titulo_sessao: tituloSessao,
    data_hora: dataHora,
    link_ou_local: linkOuLocal,
  };
}

async function removerSessao(idClubeRaw, idSessaoRaw, utilizador) {
  const idClube = lerId(idClubeRaw, 'ID do clube');
  const idSessao = lerId(idSessaoRaw, 'ID da sessão');
  const clube = await garantirClubeExiste(idClube);
  await garantirGestorDoClube(clube, utilizador);

  const [resultado] = await pool.query(
    'DELETE FROM sessoes_leitura WHERE id_sessao = ? AND id_clube = ?',
    [idSessao, idClube]
  );

  if (resultado.affectedRows === 0) {
    throw criarErro(404, 'Sessão de leitura não encontrada.');
  }
}

// Lista o histórico de mensagens do chat do clube (da mais antiga para a mais recente)
async function listarMensagens(idClubeRaw, utilizador, query) {
  if (!query) {
    query = {};
  }

  const idClube = lerId(idClubeRaw, 'ID do clube');
  await garantirClubeExiste(idClube);

  // Só membros do clube (ou administrador) podem ver o chat
  const membro = await obterMembro(idClube, utilizador.id);
  if (!membro && utilizador.perfil !== 'administrador') {
    throw criarErro(403, 'Tens de aderir ao clube para ver as mensagens.');
  }

  let limit = 50;
  if (query.limit !== undefined) {
    const limitNumero = Number(query.limit);
    if (Number.isInteger(limitNumero) && limitNumero >= 1) {
      limit = limitNumero;
    }
  }
  if (limit > 100) {
    limit = 100;
  }

  // Buscamos as mais recentes primeiro e depois invertemos a lista para ordem de leitura
  const [linhas] = await pool.query(
    `SELECT m.id_mensagem, m.id_clube, m.id_utilizador, u.nome AS nome_utilizador,
            m.conteudo, m.data_envio
     FROM mensagens_clube m
     INNER JOIN utilizadores u ON u.id_utilizador = m.id_utilizador
     WHERE m.id_clube = ?
     ORDER BY m.data_envio DESC, m.id_mensagem DESC
     LIMIT ?`,
    [idClube, limit]
  );

  linhas.reverse();
  return { dados: linhas };
}

// Guarda uma nova mensagem no chat do clube (usado pela API e também pelo Socket.IO)
async function criarMensagem(idClubeRaw, idUtilizador, body) {
  if (!body) {
    body = {};
  }

  const idClube = lerId(idClubeRaw, 'ID do clube');
  await garantirClubeExiste(idClube);

  const membro = await obterMembro(idClube, idUtilizador);
  if (!membro) {
    throw criarErro(403, 'Tens de aderir ao clube para enviar mensagens.');
  }

  let conteudo = '';
  if (typeof body.conteudo === 'string') {
    conteudo = body.conteudo.trim();
  }
  if (conteudo === '' || conteudo.length > 2000) {
    throw criarErro(400, 'A mensagem deve ter entre 1 e 2000 caracteres.');
  }

  const [resultado] = await pool.query(
    'INSERT INTO mensagens_clube (id_clube, id_utilizador, conteudo) VALUES (?, ?, ?)',
    [idClube, idUtilizador, conteudo]
  );

  const [linhas] = await pool.query(
    `SELECT m.id_mensagem, m.id_clube, m.id_utilizador, u.nome AS nome_utilizador,
            m.conteudo, m.data_envio
     FROM mensagens_clube m
     INNER JOIN utilizadores u ON u.id_utilizador = m.id_utilizador
     WHERE m.id_mensagem = ?`,
    [resultado.insertId]
  );

  return linhas[0];
}

module.exports = {
  listar,
  obterPorId,
  criar,
  atualizar,
  definirLivroAtual,
  remover,
  aderir,
  sair,
  listarSessoes,
  criarSessao,
  atualizarSessao,
  removerSessao,
  listarMensagens,
  criarMensagem,
  obterMembro,
};
