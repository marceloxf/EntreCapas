// Backoffice de administração (acesso reservado ao perfil administrador)

let idLivroEdicao = null;
let idAutorEdicao = null;
let idGeneroEdicao = null;
let cacheAutores = [];
let cacheGeneros = [];
let cacheLivros = [];

function mudarSeparador(nomeTab) {
  const botoes = document.querySelectorAll('.tab-btn');
  for (let i = 0; i < botoes.length; i++) {
    if (botoes[i].getAttribute('data-tab') === nomeTab) {
      botoes[i].className = 'tab-btn ativo';
    } else {
      botoes[i].className = 'tab-btn';
    }
  }

  const paineis = document.querySelectorAll('.painel-admin');
  for (let i = 0; i < paineis.length; i++) {
    if (paineis[i].id === 'painel-' + nomeTab) {
      paineis[i].className = 'painel-admin';
    } else {
      paineis[i].className = 'painel-admin escondido';
    }
  }
}

async function carregarResumo() {
  const s = await pedidoApi('/admin/resumo');
  document.getElementById('stats-admin').innerHTML =
    '<div class="stat-card"><div class="stat-valor">' + s.livros + '</div><div class="stat-label">Livros</div></div>' +
    '<div class="stat-card"><div class="stat-valor">' + s.autores + '</div><div class="stat-label">Autores</div></div>' +
    '<div class="stat-card"><div class="stat-valor">' + s.generos + '</div><div class="stat-label">Géneros</div></div>' +
    '<div class="stat-card"><div class="stat-valor">' + s.utilizadores + '</div><div class="stat-label">Utilizadores</div></div>' +
    '<div class="stat-card"><div class="stat-valor">' + s.criticas + '</div><div class="stat-label">Críticas</div></div>' +
    '<div class="stat-card"><div class="stat-valor">' + s.clubes + '</div><div class="stat-label">Clubes</div></div>';
}

// ============================================================
// 1. Open Library
// ============================================================
async function pesquisarOpenLibrary(termo) {
  const container = document.getElementById('resultados-ol');
  const aviso = document.getElementById('aviso');
  const res = await pedidoApi('/livros/externo/pesquisa?q=' + encodeURIComponent(termo) + '&limit=10');

  if (res.dados.length === 0) {
    container.innerHTML = '<p class="vazio">Nenhum resultado encontrado na Open Library.</p>';
    return;
  }

  let html =
    '<table class="tabela"><thead><tr>' +
    '<th>Capa</th><th>Título</th><th>Autores</th><th>ISBN</th><th>Ano</th><th>Ação</th>' +
    '</tr></thead><tbody>';

  for (let i = 0; i < res.dados.length; i++) {
    const item = res.dados[i];
    let acao = '<span class="subtitulo">Sem ISBN</span>';
    if (item.ja_existe_local) {
      acao = '<span class="badge badge-verde">Já existe</span>';
    } else if (item.isbn) {
      acao =
        '<button type="button" class="btn btn-destaque btn-pequeno btn-importar-ol" data-isbn="' +
        escaparHtml(item.isbn) +
        '">Importar</button>';
    }

    html +=
      '<tr>' +
      '<td><img class="capa-mini" src="' + capaDoLivro(item.capa_url) + '" alt="Capa" onerror="this.onerror=null;this.src=\'/img/sem-capa.svg\';" /></td>' +
      '<td><strong>' + escaparHtml(item.titulo) + '</strong></td>' +
      '<td>' + escaparHtml((item.autores || []).join(', ')) + '</td>' +
      '<td>' + escaparHtml(item.isbn || '—') + '</td>' +
      '<td>' + (item.ano_publicacao || '—') + '</td>' +
      '<td>' + acao + '</td>' +
      '</tr>';
  }

  html += '</tbody></table>';
  container.innerHTML = html;

  const botoes = document.querySelectorAll('.btn-importar-ol');
  for (let i = 0; i < botoes.length; i++) {
    botoes[i].addEventListener('click', async function () {
      const isbn = this.getAttribute('data-isbn');
      try {
        const criado = await pedidoApi('/livros/importar-isbn', {
          method: 'POST',
          body: { isbn: isbn },
        });
        mostrarAviso(aviso, 'Livro "' + criado.titulo + '" importado com sucesso!', 'sucesso');
        await recarregarCatalogo();
        await pesquisarOpenLibrary(termo);
      } catch (erro) {
        mostrarAviso(aviso, erro.message, 'erro');
      }
    });
  }
}

// ============================================================
// 2. Livros
// ============================================================
function desenharCheckboxes(idContainer, lista, campoId, selecionados) {
  const container = document.getElementById(idContainer);
  if (lista.length === 0) {
    container.innerHTML = '<span class="vazio">Sem registos.</span>';
    return;
  }

  let html = '';
  for (let i = 0; i < lista.length; i++) {
    const item = lista[i];
    const valor = item[campoId];
    const marcado = selecionados.includes(valor) ? ' checked' : '';
    html +=
      '<label class="checkbox-item">' +
      '<input type="checkbox" value="' + valor + '"' + marcado + ' /> ' +
      escaparHtml(item.nome) +
      '</label>';
  }
  container.innerHTML = html;
}

function lerCheckboxesSelecionados(idContainer) {
  const inputs = document.querySelectorAll('#' + idContainer + ' input[type="checkbox"]');
  const ids = [];
  for (let i = 0; i < inputs.length; i++) {
    if (inputs[i].checked) {
      ids.push(Number(inputs[i].value));
    }
  }
  return ids;
}

function limparFormLivro() {
  idLivroEdicao = null;
  document.getElementById('form-livro').reset();
  document.getElementById('titulo-form-livro').textContent = 'Adicionar novo livro';
  document.getElementById('btn-guardar-livro').textContent = 'Criar livro';
  document.getElementById('btn-cancelar-livro').className = 'btn btn-secundario escondido';
  desenharCheckboxes('livro-autores-lista', cacheAutores, 'id_autor', []);
  desenharCheckboxes('livro-generos-lista', cacheGeneros, 'id_genero', []);
}

async function carregarLivrosAdmin() {
  const aviso = document.getElementById('aviso');
  const res = await pedidoApi('/livros?limit=50&ordenar=recentes');
  cacheLivros = res.dados;

  const container = document.getElementById('tabela-livros');
  if (cacheLivros.length === 0) {
    container.innerHTML = '<p class="vazio">Nenhum livro no catálogo.</p>';
    return;
  }

  let html =
    '<table class="tabela"><thead><tr>' +
    '<th>Capa</th><th>Título</th><th>ISBN</th><th>Autores</th><th>Nota</th><th>Ações</th>' +
    '</tr></thead><tbody>';

  for (let i = 0; i < cacheLivros.length; i++) {
    const l = cacheLivros[i];
    const nomes = [];
    for (let j = 0; j < l.autores.length; j++) {
      nomes.push(l.autores[j].nome);
    }

    html +=
      '<tr>' +
      '<td><img class="capa-mini" src="' + capaDoLivro(l.capa_url) + '" alt="Capa" onerror="this.onerror=null;this.src=\'/img/sem-capa.svg\';" /></td>' +
      '<td><a href="/livro.html?id=' + l.id_livro + '"><strong>' + escaparHtml(l.titulo) + '</strong></a></td>' +
      '<td>' + escaparHtml(l.isbn) + '</td>' +
      '<td>' + escaparHtml(nomes.join(', ') || '—') + '</td>' +
      '<td>' + (l.total_criticas > 0 ? l.classificacao_media.toFixed(1) + '★' : '—') + '</td>' +
      '<td class="linha-inline">' +
      '<button type="button" class="btn btn-secundario btn-pequeno btn-editar-livro" data-id="' + l.id_livro + '">Editar</button>' +
      '<button type="button" class="btn btn-perigo btn-pequeno btn-apagar-livro" data-id="' + l.id_livro + '">Apagar</button>' +
      '</td></tr>';
  }

  html += '</tbody></table>';
  container.innerHTML = html;

  const editarBtns = document.querySelectorAll('.btn-editar-livro');
  for (let i = 0; i < editarBtns.length; i++) {
    editarBtns[i].addEventListener('click', function () {
      const id = Number(this.getAttribute('data-id'));
      let livro = null;
      for (let j = 0; j < cacheLivros.length; j++) {
        if (cacheLivros[j].id_livro === id) {
          livro = cacheLivros[j];
          break;
        }
      }
      if (!livro) {
        return;
      }

      idLivroEdicao = livro.id_livro;
      document.getElementById('livro-titulo').value = livro.titulo;
      document.getElementById('livro-isbn').value = livro.isbn;
      document.getElementById('livro-ano').value = livro.ano_publicacao || '';
      document.getElementById('livro-paginas').value = livro.num_paginas || '';
      document.getElementById('livro-capa').value = livro.capa_url || '';
      document.getElementById('livro-sinopse').value = livro.sinopse || '';

      const idsAut = [];
      for (let j = 0; j < livro.autores.length; j++) {
        idsAut.push(livro.autores[j].id_autor);
      }
      const idsGen = [];
      for (let j = 0; j < livro.generos.length; j++) {
        idsGen.push(livro.generos[j].id_genero);
      }
      desenharCheckboxes('livro-autores-lista', cacheAutores, 'id_autor', idsAut);
      desenharCheckboxes('livro-generos-lista', cacheGeneros, 'id_genero', idsGen);

      document.getElementById('titulo-form-livro').textContent = 'Editar livro #' + livro.id_livro;
      document.getElementById('btn-guardar-livro').textContent = 'Guardar alterações';
      document.getElementById('btn-cancelar-livro').className = 'btn btn-secundario';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  const apagarBtns = document.querySelectorAll('.btn-apagar-livro');
  for (let i = 0; i < apagarBtns.length; i++) {
    apagarBtns[i].addEventListener('click', async function () {
      const id = this.getAttribute('data-id');
      if (!window.confirm('Apagar este livro do catálogo?')) {
        return;
      }
      try {
        await pedidoApi('/livros/' + id, { method: 'DELETE' });
        mostrarAviso(aviso, 'Livro apagado.', 'sucesso');
        await recarregarCatalogo();
      } catch (erro) {
        mostrarAviso(aviso, erro.message, 'erro');
      }
    });
  }
}

// ============================================================
// 3. Autores
// ============================================================
function limparFormAutor() {
  idAutorEdicao = null;
  document.getElementById('form-autor').reset();
  document.getElementById('titulo-form-autor').textContent = 'Adicionar autor';
  document.getElementById('btn-guardar-autor').textContent = 'Criar autor';
  document.getElementById('btn-cancelar-autor').className = 'btn btn-secundario escondido';
}

async function carregarAutoresAdmin() {
  const aviso = document.getElementById('aviso');
  const res = await pedidoApi('/autores?limit=50');
  cacheAutores = res.dados;
  desenharCheckboxes(
    'livro-autores-lista',
    cacheAutores,
    'id_autor',
    lerCheckboxesSelecionados('livro-autores-lista')
  );

  const container = document.getElementById('tabela-autores');
  if (cacheAutores.length === 0) {
    container.innerHTML = '<p class="vazio">Nenhum autor registado.</p>';
    return;
  }

  let html = '<table class="tabela"><thead><tr><th>Nome</th><th>Biografia</th><th>Ações</th></tr></thead><tbody>';
  for (let i = 0; i < cacheAutores.length; i++) {
    const a = cacheAutores[i];
    html +=
      '<tr>' +
      '<td><strong>' + escaparHtml(a.nome) + '</strong></td>' +
      '<td>' + escaparHtml(a.biografia || '—') + '</td>' +
      '<td class="linha-inline">' +
      '<button type="button" class="btn btn-secundario btn-pequeno btn-editar-autor" data-id="' + a.id_autor + '">Editar</button>' +
      '<button type="button" class="btn btn-perigo btn-pequeno btn-apagar-autor" data-id="' + a.id_autor + '">Apagar</button>' +
      '</td></tr>';
  }
  html += '</tbody></table>';
  container.innerHTML = html;

  const editarBtns = document.querySelectorAll('.btn-editar-autor');
  for (let i = 0; i < editarBtns.length; i++) {
    editarBtns[i].addEventListener('click', function () {
      const id = Number(this.getAttribute('data-id'));
      for (let j = 0; j < cacheAutores.length; j++) {
        if (cacheAutores[j].id_autor === id) {
          idAutorEdicao = id;
          document.getElementById('autor-nome').value = cacheAutores[j].nome;
          document.getElementById('autor-biografia').value = cacheAutores[j].biografia || '';
          document.getElementById('titulo-form-autor').textContent = 'Editar autor #' + id;
          document.getElementById('btn-guardar-autor').textContent = 'Guardar alterações';
          document.getElementById('btn-cancelar-autor').className = 'btn btn-secundario';
          break;
        }
      }
    });
  }

  const apagarBtns = document.querySelectorAll('.btn-apagar-autor');
  for (let i = 0; i < apagarBtns.length; i++) {
    apagarBtns[i].addEventListener('click', async function () {
      const id = this.getAttribute('data-id');
      if (!window.confirm('Apagar este autor?')) {
        return;
      }
      try {
        await pedidoApi('/autores/' + id, { method: 'DELETE' });
        mostrarAviso(aviso, 'Autor apagado.', 'sucesso');
        await recarregarCatalogo();
      } catch (erro) {
        mostrarAviso(aviso, erro.message, 'erro');
      }
    });
  }
}

// ============================================================
// 4. Géneros
// ============================================================
function limparFormGenero() {
  idGeneroEdicao = null;
  document.getElementById('form-genero').reset();
  document.getElementById('titulo-form-genero').textContent = 'Adicionar género';
  document.getElementById('btn-guardar-genero').textContent = 'Criar género';
  document.getElementById('btn-cancelar-genero').className = 'btn btn-secundario escondido';
}

async function carregarGenerosAdmin() {
  const aviso = document.getElementById('aviso');
  const res = await pedidoApi('/generos');
  cacheGeneros = res.dados;
  desenharCheckboxes(
    'livro-generos-lista',
    cacheGeneros,
    'id_genero',
    lerCheckboxesSelecionados('livro-generos-lista')
  );

  const container = document.getElementById('tabela-generos');
  if (cacheGeneros.length === 0) {
    container.innerHTML = '<p class="vazio">Nenhum género registado.</p>';
    return;
  }

  let html = '<table class="tabela"><thead><tr><th>Nome</th><th>Livros</th><th>Ações</th></tr></thead><tbody>';
  for (let i = 0; i < cacheGeneros.length; i++) {
    const g = cacheGeneros[i];
    html +=
      '<tr>' +
      '<td><strong>' + escaparHtml(g.nome) + '</strong></td>' +
      '<td>' + g.total_livros + '</td>' +
      '<td class="linha-inline">' +
      '<button type="button" class="btn btn-secundario btn-pequeno btn-editar-genero" data-id="' + g.id_genero + '" data-nome="' + escaparHtml(g.nome) + '">Editar</button>' +
      '<button type="button" class="btn btn-perigo btn-pequeno btn-apagar-genero" data-id="' + g.id_genero + '">Apagar</button>' +
      '</td></tr>';
  }
  html += '</tbody></table>';
  container.innerHTML = html;

  const editarBtns = document.querySelectorAll('.btn-editar-genero');
  for (let i = 0; i < editarBtns.length; i++) {
    editarBtns[i].addEventListener('click', function () {
      idGeneroEdicao = Number(this.getAttribute('data-id'));
      document.getElementById('genero-nome').value = this.getAttribute('data-nome');
      document.getElementById('titulo-form-genero').textContent = 'Editar género #' + idGeneroEdicao;
      document.getElementById('btn-guardar-genero').textContent = 'Guardar alterações';
      document.getElementById('btn-cancelar-genero').className = 'btn btn-secundario';
    });
  }

  const apagarBtns = document.querySelectorAll('.btn-apagar-genero');
  for (let i = 0; i < apagarBtns.length; i++) {
    apagarBtns[i].addEventListener('click', async function () {
      const id = this.getAttribute('data-id');
      if (!window.confirm('Apagar este género?')) {
        return;
      }
      try {
        await pedidoApi('/generos/' + id, { method: 'DELETE' });
        mostrarAviso(aviso, 'Género apagado.', 'sucesso');
        await recarregarCatalogo();
      } catch (erro) {
        mostrarAviso(aviso, erro.message, 'erro');
      }
    });
  }
}

// ============================================================
// 5. Moderação (Críticas e Clubes)
// ============================================================
async function carregarModeracao() {
  const aviso = document.getElementById('aviso');
  const criticasRes = await pedidoApi('/criticas?limit=50');
  const critDiv = document.getElementById('tabela-criticas');

  if (criticasRes.dados.length === 0) {
    critDiv.innerHTML = '<p class="vazio">Sem críticas.</p>';
  } else {
    let html = '<table class="tabela"><thead><tr><th>Livro</th><th>Utilizador</th><th>Nota</th><th>Texto</th><th>Ação</th></tr></thead><tbody>';
    for (let i = 0; i < criticasRes.dados.length; i++) {
      const c = criticasRes.dados[i];
      html +=
        '<tr>' +
        '<td>' + escaparHtml(c.titulo_livro) + '</td>' +
        '<td>' + escaparHtml(c.nome_utilizador) + '</td>' +
        '<td class="nota">★ ' + c.classificacao + '</td>' +
        '<td>' + escaparHtml(c.texto || '—') + '</td>' +
        '<td><button type="button" class="btn btn-perigo btn-pequeno btn-apagar-critica-adm" data-id="' + c.id_critica + '">Apagar</button></td>' +
        '</tr>';
    }
    html += '</tbody></table>';
    critDiv.innerHTML = html;

    const btns = document.querySelectorAll('.btn-apagar-critica-adm');
    for (let i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', async function () {
        if (!window.confirm('Apagar esta crítica?')) {
          return;
        }
        try {
          await pedidoApi('/criticas/' + this.getAttribute('data-id'), { method: 'DELETE' });
          mostrarAviso(aviso, 'Crítica apagada.', 'sucesso');
          await carregarResumo();
          await carregarModeracao();
        } catch (erro) {
          mostrarAviso(aviso, erro.message, 'erro');
        }
      });
    }
  }

  const clubesRes = await pedidoApi('/clubes?limit=50');
  const clubDiv = document.getElementById('tabela-clubes');

  if (clubesRes.dados.length === 0) {
    clubDiv.innerHTML = '<p class="vazio">Sem clubes.</p>';
  } else {
    let html = '<table class="tabela"><thead><tr><th>Nome</th><th>Criador</th><th>Membros</th><th>Ações</th></tr></thead><tbody>';
    for (let i = 0; i < clubesRes.dados.length; i++) {
      const cl = clubesRes.dados[i];
      html +=
        '<tr>' +
        '<td><strong>' + escaparHtml(cl.nome) + '</strong></td>' +
        '<td>' + escaparHtml(cl.nome_criador) + '</td>' +
        '<td>' + cl.total_membros + '</td>' +
        '<td class="linha-inline">' +
        '<a href="/clube.html?id=' + cl.id_clube + '" class="btn btn-secundario btn-pequeno">Abrir</a>' +
        '<button type="button" class="btn btn-perigo btn-pequeno btn-apagar-clube-adm" data-id="' + cl.id_clube + '">Apagar</button>' +
        '</td></tr>';
    }
    html += '</tbody></table>';
    clubDiv.innerHTML = html;

    const btns = document.querySelectorAll('.btn-apagar-clube-adm');
    for (let i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', async function () {
        if (!window.confirm('Apagar este clube e todas as suas sessões/mensagens?')) {
          return;
        }
        try {
          await pedidoApi('/clubes/' + this.getAttribute('data-id'), { method: 'DELETE' });
          mostrarAviso(aviso, 'Clube apagado.', 'sucesso');
          await carregarResumo();
          await carregarModeracao();
        } catch (erro) {
          mostrarAviso(aviso, erro.message, 'erro');
        }
      });
    }
  }
}

// ============================================================
// 6. Utilizadores
// ============================================================
async function carregarUtilizadores() {
  const aviso = document.getElementById('aviso');
  const adminAtual = obterUtilizador();
  const res = await pedidoApi('/admin/utilizadores');
  const div = document.getElementById('tabela-utilizadores');

  let html = '<table class="tabela"><thead><tr><th>Nome</th><th>Email</th><th>Origem</th><th>Perfil</th><th>Ação</th></tr></thead><tbody>';
  for (let i = 0; i < res.dados.length; i++) {
    const u = res.dados[i];
    const origem = u.oauth_provider ? escaparHtml(u.oauth_provider) : 'local';
    let acao = '<span class="subtitulo">A tua conta</span>';
    if (!adminAtual || u.id_utilizador !== adminAtual.id_utilizador) {
      const novoPerfil = u.perfil === 'administrador' ? 'leitor' : 'administrador';
      const textoBtn = u.perfil === 'administrador' ? 'Passar a leitor' : 'Tornar admin';
      acao =
        '<button type="button" class="btn btn-secundario btn-pequeno btn-perfil" data-id="' +
        u.id_utilizador +
        '" data-perfil="' +
        novoPerfil +
        '">' +
        textoBtn +
        '</button>';
    }

    html +=
      '<tr>' +
      '<td><strong>' + escaparHtml(u.nome) + '</strong></td>' +
      '<td>' + escaparHtml(u.email) + '</td>' +
      '<td>' + origem + '</td>' +
      '<td><span class="badge ' + (u.perfil === 'administrador' ? 'badge-verde' : '') + '">' + escaparHtml(u.perfil) + '</span></td>' +
      '<td>' + acao + '</td>' +
      '</tr>';
  }
  html += '</tbody></table>';
  div.innerHTML = html;

  const btns = document.querySelectorAll('.btn-perfil');
  for (let i = 0; i < btns.length; i++) {
    btns[i].addEventListener('click', async function () {
      const id = this.getAttribute('data-id');
      const perfil = this.getAttribute('data-perfil');
      try {
        await pedidoApi('/admin/utilizadores/' + id + '/perfil', {
          method: 'PATCH',
          body: { perfil: perfil },
        });
        mostrarAviso(aviso, 'Perfil atualizado!', 'sucesso');
        await carregarUtilizadores();
      } catch (erro) {
        mostrarAviso(aviso, erro.message, 'erro');
      }
    });
  }
}

async function recarregarCatalogo() {
  await carregarResumo();
  await carregarAutoresAdmin();
  await carregarGenerosAdmin();
  await carregarLivrosAdmin();
}

document.addEventListener('DOMContentLoaded', async function () {
  montarNavegacao('admin');
  const aviso = document.getElementById('aviso');
  const utilizador = obterUtilizador();

  if (!utilizador || utilizador.perfil !== 'administrador') {
    document.getElementById('aviso-restrito').className = 'cartao';
    return;
  }

  document.getElementById('conteudo-admin').className = '';

  const tabBtns = document.querySelectorAll('.tab-btn');
  for (let i = 0; i < tabBtns.length; i++) {
    tabBtns[i].addEventListener('click', function () {
      mudarSeparador(this.getAttribute('data-tab'));
    });
  }

  try {
    await recarregarCatalogo();
    await carregarModeracao();
    await carregarUtilizadores();
  } catch (erro) {
    mostrarAviso(aviso, erro.message, 'erro');
  }

  // Importar por ISBN
  document.getElementById('form-importar-isbn').addEventListener('submit', async function (evento) {
    evento.preventDefault();
    const input = document.getElementById('importar-isbn');
    try {
      const criado = await pedidoApi('/livros/importar-isbn', {
        method: 'POST',
        body: { isbn: input.value.trim() },
      });
      input.value = '';
      mostrarAviso(aviso, 'Livro "' + criado.titulo + '" importado com sucesso!', 'sucesso');
      await recarregarCatalogo();
    } catch (erro) {
      mostrarAviso(aviso, erro.message, 'erro');
    }
  });

  // Pesquisa Open Library
  document.getElementById('form-pesquisa-ol').addEventListener('submit', async function (evento) {
    evento.preventDefault();
    const termo = document.getElementById('pesquisa-ol').value.trim();
    try {
      await pesquisarOpenLibrary(termo);
    } catch (erro) {
      mostrarAviso(aviso, erro.message, 'erro');
    }
  });

  // Criar/Editar Livro
  document.getElementById('form-livro').addEventListener('submit', async function (evento) {
    evento.preventDefault();
    const payload = {
      titulo: document.getElementById('livro-titulo').value.trim(),
      isbn: document.getElementById('livro-isbn').value.trim(),
      ano_publicacao: document.getElementById('livro-ano').value || null,
      num_paginas: document.getElementById('livro-paginas').value || null,
      capa_url: document.getElementById('livro-capa').value.trim() || null,
      sinopse: document.getElementById('livro-sinopse').value.trim() || null,
      autores: lerCheckboxesSelecionados('livro-autores-lista'),
      generos: lerCheckboxesSelecionados('livro-generos-lista'),
    };

    try {
      if (idLivroEdicao) {
        await pedidoApi('/livros/' + idLivroEdicao, { method: 'PUT', body: payload });
        mostrarAviso(aviso, 'Livro atualizado!', 'sucesso');
      } else {
        await pedidoApi('/livros', { method: 'POST', body: payload });
        mostrarAviso(aviso, 'Livro criado!', 'sucesso');
      }
      limparFormLivro();
      await recarregarCatalogo();
    } catch (erro) {
      mostrarAviso(aviso, erro.message, 'erro');
    }
  });
  document.getElementById('btn-cancelar-livro').addEventListener('click', limparFormLivro);

  // Criar/Editar Autor
  document.getElementById('form-autor').addEventListener('submit', async function (evento) {
    evento.preventDefault();
    const payload = {
      nome: document.getElementById('autor-nome').value.trim(),
      biografia: document.getElementById('autor-biografia').value.trim() || null,
    };
    try {
      if (idAutorEdicao) {
        await pedidoApi('/autores/' + idAutorEdicao, { method: 'PUT', body: payload });
        mostrarAviso(aviso, 'Autor atualizado!', 'sucesso');
      } else {
        await pedidoApi('/autores', { method: 'POST', body: payload });
        mostrarAviso(aviso, 'Autor criado!', 'sucesso');
      }
      limparFormAutor();
      await recarregarCatalogo();
    } catch (erro) {
      mostrarAviso(aviso, erro.message, 'erro');
    }
  });
  document.getElementById('btn-cancelar-autor').addEventListener('click', limparFormAutor);

  // Criar/Editar Género
  document.getElementById('form-genero').addEventListener('submit', async function (evento) {
    evento.preventDefault();
    const payload = { nome: document.getElementById('genero-nome').value.trim() };
    try {
      if (idGeneroEdicao) {
        await pedidoApi('/generos/' + idGeneroEdicao, { method: 'PUT', body: payload });
        mostrarAviso(aviso, 'Género atualizado!', 'sucesso');
      } else {
        await pedidoApi('/generos', { method: 'POST', body: payload });
        mostrarAviso(aviso, 'Género criado!', 'sucesso');
      }
      limparFormGenero();
      await recarregarCatalogo();
    } catch (erro) {
      mostrarAviso(aviso, erro.message, 'erro');
    }
  });
  document.getElementById('btn-cancelar-genero').addEventListener('click', limparFormGenero);
});
