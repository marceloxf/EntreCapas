// Página de login, registo e receção do token devolvido pelo Google OAuth

async function processarTokenGoogle() {
  const hash = window.location.hash;
  if (!hash || !hash.startsWith('#token=')) {
    return false;
  }

  const token = decodeURIComponent(hash.slice(7));
  if (!token) {
    return false;
  }

  const aviso = document.getElementById('aviso');
  try {
    localStorage.setItem('entrecapas_token', token);
    const utilizador = await pedidoApi('/auth/me');
    guardarSessao(token, utilizador);
    window.location.href = '/index.html';
    return true;
  } catch (erro) {
    limparSessao();
    mostrarAviso(aviso, 'Não foi possível concluir o login com Google.', 'erro');
    return false;
  }
}

document.addEventListener('DOMContentLoaded', async function () {
  montarNavegacao('login');

  const redirecionou = await processarTokenGoogle();
  if (redirecionou) {
    return;
  }

  const tabLogin = document.getElementById('tab-login');
  const tabRegisto = document.getElementById('tab-registo');
  const formLogin = document.getElementById('form-login');
  const formRegisto = document.getElementById('form-registo');
  const aviso = document.getElementById('aviso');

  tabLogin.addEventListener('click', function () {
    tabLogin.className = 'tab-btn ativo';
    tabRegisto.className = 'tab-btn';
    formLogin.className = '';
    formRegisto.className = 'escondido';
    mostrarAviso(aviso, '');
  });

  tabRegisto.addEventListener('click', function () {
    tabRegisto.className = 'tab-btn ativo';
    tabLogin.className = 'tab-btn';
    formRegisto.className = '';
    formLogin.className = 'escondido';
    mostrarAviso(aviso, '');
  });

  formLogin.addEventListener('submit', async function (evento) {
    evento.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;

    try {
      const res = await pedidoApi('/auth/login', {
        method: 'POST',
        body: { email: email, password: password },
      });
      guardarSessao(res.token, res.utilizador);
      window.location.href = '/index.html';
    } catch (erro) {
      mostrarAviso(aviso, erro.message, 'erro');
    }
  });

  formRegisto.addEventListener('submit', async function (evento) {
    evento.preventDefault();
    const nome = document.getElementById('registo-nome').value.trim();
    const email = document.getElementById('registo-email').value.trim();
    const password = document.getElementById('registo-password').value;

    try {
      const res = await pedidoApi('/auth/registo', {
        method: 'POST',
        body: { nome: nome, email: email, password: password },
      });
      guardarSessao(res.token, res.utilizador);
      window.location.href = '/index.html';
    } catch (erro) {
      mostrarAviso(aviso, erro.message, 'erro');
    }
  });
});
