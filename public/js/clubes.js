// Página de listagem e criação de clubes de leitura

async function carregarOpcoesLivros() {
  if (!obterUtilizador()) {
    return;
  }

  const select = document.getElementById('clube-livro');
  const res = await pedidoApi('/livros?limit=50');
  for (let i = 0; i < res.dados.length; i++) {
    const l = res.dados[i];
    const opcao = document.createElement('option');
    opcao.value = l.id_livro;
    opcao.textContent = l.titulo;
    select.appendChild(opcao);
  }
}

async function carregarClubes() {
  const aviso = document.getElementById('aviso');
  const grelha = document.getElementById('grelha-clubes');
  const termo = document.getElementById('pesquisa-clube').value.trim();

  let caminho = '/clubes?limit=24';
  if (termo !== '') {
    caminho += '&q=' + encodeURIComponent(termo);
  }

  try {
    const res = await pedidoApi(caminho);
    if (res.dados.length === 0) {
      grelha.innerHTML = '<p class="vazio">Ainda não existem clubes para mostrar.</p>';
      return;
    }

    let html = '';
    for (let i = 0; i < res.dados.length; i++) {
      const c = res.dados[i];

      let livroTexto = 'Sem livro definido';
      if (c.titulo_livro_atual) {
        livroTexto = 'A ler: ' + escaparHtml(c.titulo_livro_atual);
      }

      let desc = 'Sem descrição.';
      if (c.descricao) {
        desc = escaparHtml(c.descricao);
      }

      html +=
        '<article class="cartao" style="margin-bottom: 0; display: flex; flex-direction: column; gap: 10px;">' +
        '<h3>' + escaparHtml(c.nome) + '</h3>' +
        '<p class="subtitulo">' + desc + '</p>' +
        '<div class="badges">' +
        '<span class="badge badge-verde">' + c.total_membros + ' membros</span>' +
        '<span class="badge">' + livroTexto + '</span>' +
        '</div>' +
        '<p class="subtitulo" style="font-size: 0.84rem;">Criado por ' + escaparHtml(c.nome_criador) + '</p>' +
        '<div style="margin-top: auto;">' +
        '<a href="/clube.html?id=' + c.id_clube + '" class="btn btn-pequeno">Abrir clube</a>' +
        '</div>' +
        '</article>';
    }

    grelha.innerHTML = html;
  } catch (erro) {
    mostrarAviso(aviso, erro.message, 'erro');
  }
}

document.addEventListener('DOMContentLoaded', async function () {
  montarNavegacao('clubes');
  const aviso = document.getElementById('aviso');

  if (obterUtilizador()) {
    document.getElementById('zona-criar-clube').className = 'cartao';
    try {
      await carregarOpcoesLivros();
    } catch (erro) {
      mostrarAviso(aviso, erro.message, 'erro');
    }
  }

  await carregarClubes();

  document.getElementById('form-pesquisa-clubes').addEventListener('submit', function (evento) {
    evento.preventDefault();
    carregarClubes();
  });

  document.getElementById('form-criar-clube').addEventListener('submit', async function (evento) {
    evento.preventDefault();
    const nome = document.getElementById('clube-nome').value.trim();
    const descricao = document.getElementById('clube-descricao').value.trim();
    const idLivro = document.getElementById('clube-livro').value;

    const payload = { nome: nome, descricao: descricao };
    if (idLivro !== '') {
      payload.id_livro_atual = Number(idLivro);
    }

    try {
      const novo = await pedidoApi('/clubes', {
        method: 'POST',
        body: payload,
      });
      window.location.href = '/clube.html?id=' + novo.id_clube;
    } catch (erro) {
      mostrarAviso(aviso, erro.message, 'erro');
    }
  });
});
