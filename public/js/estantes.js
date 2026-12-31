// Página de estantes pessoais, estatísticas de leitura e recomendações

async function carregarEstatisticas() {
  const stats = await pedidoApi('/estantes/estatisticas');
  const grelha = document.getElementById('grelha-stats');

  let genero = '—';
  if (stats.genero_favorito) {
    genero = escaparHtml(stats.genero_favorito);
  }

  grelha.innerHTML =
    '<div class="stat-card"><div class="stat-valor">' + stats.quero_ler + '</div><div class="stat-label">Quero ler</div></div>' +
    '<div class="stat-card"><div class="stat-valor">' + stats.a_ler + '</div><div class="stat-label">A ler</div></div>' +
    '<div class="stat-card"><div class="stat-valor">' + stats.lido + '</div><div class="stat-label">Lidos</div></div>' +
    '<div class="stat-card"><div class="stat-valor">' + stats.paginas_lidas + '</div><div class="stat-label">Páginas lidas</div></div>' +
    '<div class="stat-card"><div class="stat-valor">' + stats.media_avaliacoes.toFixed(1) + '★</div><div class="stat-label">Média das críticas</div></div>' +
    '<div class="stat-card"><div class="stat-valor" style="font-size: 1.2rem;">' + genero + '</div><div class="stat-label">Género favorito</div></div>';
}

async function carregarRecomendacoes() {
  const res = await pedidoApi('/estantes/recomendacoes');
  const container = document.getElementById('lista-recomendacoes');

  if (res.dados.length === 0) {
    container.innerHTML = '<p class="vazio">Ainda não existem recomendações disponíveis.</p>';
    return;
  }

  let html = '';
  for (let i = 0; i < res.dados.length; i++) {
    const livro = res.dados[i];
    html +=
      '<div class="mini-livro">' +
      '<a href="/livro.html?id=' + livro.id_livro + '">' +
      '<img src="' + capaDoLivro(livro.capa_url) + '" alt="Capa de ' + escaparHtml(livro.titulo) + '" onerror="this.onerror=null;this.src=\'/img/sem-capa.svg\';" />' +
      '</a>' +
      '<div class="mini-livro-corpo">' +
      '<a class="mini-livro-titulo" href="/livro.html?id=' + livro.id_livro + '">' + escaparHtml(livro.titulo) + '</a>' +
      '<span class="nota">★ ' + livro.classificacao_media.toFixed(1) + '</span>' +
      '</div>' +
      '</div>';
  }
  container.innerHTML = html;
}

async function carregarEstantes() {
  const aviso = document.getElementById('aviso');
  const res = await pedidoApi('/estantes');
  const container = document.getElementById('lista-estantes');
  const estantes = res.dados;

  let html = '';
  for (let i = 0; i < estantes.length; i++) {
    const e = estantes[i];

    let acoesEstante = '';
    if (e.tipo === 'personalizada') {
      acoesEstante =
        '<div class="linha-inline">' +
        '<button type="button" class="btn btn-secundario btn-pequeno btn-renomear" data-id="' + e.id_estante + '" data-nome="' + escaparHtml(e.nome) + '">Renomear</button>' +
        '<button type="button" class="btn btn-perigo btn-pequeno btn-apagar-estante" data-id="' + e.id_estante + '">Apagar lista</button>' +
        '</div>';
    } else {
      acoesEstante = '<span class="badge badge-verde">Estante padrão</span>';
    }

    let livrosHtml = '';
    if (e.livros.length === 0) {
      livrosHtml = '<p class="vazio">Esta estante ainda está vazia.</p>';
    } else {
      livrosHtml = '<div class="estante-livros">';
      for (let j = 0; j < e.livros.length; j++) {
        const l = e.livros[j];
        livrosHtml +=
          '<div class="mini-livro">' +
          '<a href="/livro.html?id=' + l.id_livro + '">' +
          '<img src="' + capaDoLivro(l.capa_url) + '" alt="Capa de ' + escaparHtml(l.titulo) + '" onerror="this.onerror=null;this.src=\'/img/sem-capa.svg\';" />' +
          '</a>' +
          '<div class="mini-livro-corpo">' +
          '<a class="mini-livro-titulo" href="/livro.html?id=' + l.id_livro + '">' + escaparHtml(l.titulo) + '</a>' +
          '<button type="button" class="btn btn-secundario btn-pequeno btn-remover-livro" data-estante="' + e.id_estante + '" data-livro="' + l.id_livro + '">Remover</button>' +
          '</div>' +
          '</div>';
      }
      livrosHtml += '</div>';
    }

    html +=
      '<section class="cartao">' +
      '<div class="estante-topo">' +
      '<h2>' + escaparHtml(e.nome) + ' (' + e.total_livros + ')</h2>' +
      acoesEstante +
      '</div>' +
      livrosHtml +
      '</section>';
  }

  container.innerHTML = html;

  // Ligar botões de remover livro
  const botoesRemover = document.querySelectorAll('.btn-remover-livro');
  for (let i = 0; i < botoesRemover.length; i++) {
    botoesRemover[i].addEventListener('click', async function () {
      const idEstante = this.getAttribute('data-estante');
      const idLivro = this.getAttribute('data-livro');
      try {
        await pedidoApi('/estantes/' + idEstante + '/livros/' + idLivro, { method: 'DELETE' });
        await carregarTudo();
        mostrarAviso(aviso, 'Livro removido da estante.', 'sucesso');
      } catch (erro) {
        mostrarAviso(aviso, erro.message, 'erro');
      }
    });
  }

  // Ligar botões de renomear lista personalizada
  const botoesRenomear = document.querySelectorAll('.btn-renomear');
  for (let i = 0; i < botoesRenomear.length; i++) {
    botoesRenomear[i].addEventListener('click', async function () {
      const idEstante = this.getAttribute('data-id');
      const nomeAtual = this.getAttribute('data-nome');
      const novoNome = window.prompt('Novo nome para a lista:', nomeAtual);
      if (!novoNome || novoNome.trim() === '') {
        return;
      }
      try {
        await pedidoApi('/estantes/' + idEstante, {
          method: 'PUT',
          body: { nome: novoNome.trim() },
        });
        await carregarEstantes();
        mostrarAviso(aviso, 'Lista renomeada!', 'sucesso');
      } catch (erro) {
        mostrarAviso(aviso, erro.message, 'erro');
      }
    });
  }

  // Ligar botões de apagar lista personalizada
  const botoesApagar = document.querySelectorAll('.btn-apagar-estante');
  for (let i = 0; i < botoesApagar.length; i++) {
    botoesApagar[i].addEventListener('click', async function () {
      const idEstante = this.getAttribute('data-id');
      if (!window.confirm('Tens a certeza que queres apagar esta lista personalizada?')) {
        return;
      }
      try {
        await pedidoApi('/estantes/' + idEstante, { method: 'DELETE' });
        await carregarEstantes();
        mostrarAviso(aviso, 'Lista apagada.', 'sucesso');
      } catch (erro) {
        mostrarAviso(aviso, erro.message, 'erro');
      }
    });
  }
}

async function carregarTudo() {
  await carregarEstatisticas();
  await carregarRecomendacoes();
  await carregarEstantes();
}

document.addEventListener('DOMContentLoaded', async function () {
  montarNavegacao('estantes');
  const aviso = document.getElementById('aviso');

  if (!obterUtilizador()) {
    document.getElementById('aviso-login').className = 'cartao';
    return;
  }

  document.getElementById('conteudo-estantes').className = '';

  try {
    await carregarTudo();
  } catch (erro) {
    mostrarAviso(aviso, erro.message, 'erro');
  }

  document.getElementById('form-nova-estante').addEventListener('submit', async function (evento) {
    evento.preventDefault();
    const input = document.getElementById('nova-estante-nome');
    const nome = input.value.trim();
    try {
      await pedidoApi('/estantes', {
        method: 'POST',
        body: { nome: nome },
      });
      input.value = '';
      await carregarEstantes();
      mostrarAviso(aviso, 'Nova lista criada!', 'sucesso');
    } catch (erro) {
      mostrarAviso(aviso, erro.message, 'erro');
    }
  });
});
