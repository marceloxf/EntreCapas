// ============================================================
// Funções partilhadas por todas as páginas HTML do EntreCapas
// ============================================================

function obterToken() {
  return localStorage.getItem('entrecapas_token');
}

function obterUtilizador() {
  const texto = localStorage.getItem('entrecapas_utilizador');
  if (!texto) {
    return null;
  }
  try {
    return JSON.parse(texto);
  } catch (erro) {
    return null;
  }
}

function guardarSessao(token, utilizador) {
  localStorage.setItem('entrecapas_token', token);
  localStorage.setItem('entrecapas_utilizador', JSON.stringify(utilizador));
}

function limparSessao() {
  localStorage.removeItem('entrecapas_token');
  localStorage.removeItem('entrecapas_utilizador');
}

// Protege contra injeção de HTML ao mostrar texto vindo da base de dados
function escaparHtml(texto) {
  if (texto === null || texto === undefined) {
    return '';
  }
  return String(texto)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function capaDoLivro(url) {
  if (url && url.trim() !== '') {
    return escaparHtml(url);
  }
  return '/img/sem-capa.svg';
}

function formatarData(valor) {
  if (!valor) {
    return '';
  }
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) {
    return String(valor);
  }
  return data.toLocaleString('pt-PT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// Faz pedidos à nossa API REST em /api e junta o token JWT quando existir
async function pedidoApi(caminho, opcoes) {
  if (!opcoes) {
    opcoes = {};
  }

  const headers = {};
  if (opcoes.headers) {
    const chaves = Object.keys(opcoes.headers);
    for (let i = 0; i < chaves.length; i++) {
      headers[chaves[i]] = opcoes.headers[chaves[i]];
    }
  }

  const token = obterToken();
  if (token) {
    headers.Authorization = 'Bearer ' + token;
  }

  let body = opcoes.body;
  if (body && typeof body === 'object') {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }

  const resposta = await fetch('/api' + caminho, {
    method: opcoes.method || 'GET',
    headers: headers,
    body: body,
  });

  if (resposta.status === 204) {
    return null;
  }

  let dados = null;
  try {
    dados = await resposta.json();
  } catch (erro) {
    dados = null;
  }

  if (!resposta.ok) {
    let mensagem = 'Erro ao comunicar com o servidor.';
    if (dados && dados.erro) {
      mensagem = dados.erro;
    }
    throw new Error(mensagem);
  }

  return dados;
}

function mostrarAviso(elemento, mensagem, tipo) {
  if (!elemento) {
    return;
  }
  if (!mensagem) {
    elemento.className = 'aviso escondido';
    elemento.textContent = '';
    return;
  }
  let classeTipo = 'aviso-info';
  if (tipo === 'erro') {
    classeTipo = 'aviso-erro';
  } else if (tipo === 'sucesso') {
    classeTipo = 'aviso-sucesso';
  }
  elemento.className = 'aviso ' + classeTipo;
  elemento.textContent = mensagem;
}

// Constrói a barra de navegação igual em todas as páginas
function montarNavegacao(paginaAtiva) {
  const header = document.getElementById('navbar');
  if (!header) {
    return;
  }

  const utilizador = obterUtilizador();

  let htmlLinks = '';
  htmlLinks +=
    '<a href="/index.html" class="' + (paginaAtiva === 'catalogo' ? 'ativo' : '') + '">Catálogo</a>';
  htmlLinks +=
    '<a href="/estantes.html" class="' + (paginaAtiva === 'estantes' ? 'ativo' : '') + '">Estantes</a>';
  htmlLinks +=
    '<a href="/clubes.html" class="' + (paginaAtiva === 'clubes' ? 'ativo' : '') + '">Clubes</a>';
  htmlLinks += '<a href="/api-docs" target="_blank">API Docs</a>';

  if (utilizador && utilizador.perfil === 'administrador') {
    htmlLinks +=
      '<a href="/admin.html" class="' + (paginaAtiva === 'admin' ? 'ativo' : '') + '">Backoffice</a>';
  }

  let htmlSessao = '';
  if (utilizador) {
    htmlSessao =
      '<div class="nav-utilizador">' +
      '<span class="nav-nome">Olá, ' +
      escaparHtml(utilizador.nome) +
      '</span>' +
      '<button type="button" id="btn-logout" class="btn btn-claro btn-pequeno">Sair</button>' +
      '</div>';
  } else {
    htmlSessao =
      '<div class="nav-utilizador">' +
      '<a href="/login.html" class="btn btn-claro btn-pequeno">Entrar</a>' +
      '</div>';
  }

  header.className = 'navbar';
  header.innerHTML =
    '<div class="navbar-conteudo">' +
    '<a href="/index.html" class="marca">EntreCapas</a>' +
    '<nav class="nav-links">' +
    htmlLinks +
    '</nav>' +
    htmlSessao +
    '</div>';

  const btnLogout = document.getElementById('btn-logout');
  if (btnLogout) {
    btnLogout.addEventListener('click', function () {
      limparSessao();
      window.location.href = '/index.html';
    });
  }
}
