// Página principal: catálogo de livros com pesquisa, filtros, ordenação e paginação

let paginaAtual = 1;

async function carregarFiltros() {
  const selectGenero = document.getElementById('filtro-genero');
  const selectAutor = document.getElementById('filtro-autor');

  try {
    const resGeneros = await pedidoApi('/generos');
    for (let i = 0; i < resGeneros.dados.length; i++) {
      const g = resGeneros.dados[i];
      const opcao = document.createElement('option');
      opcao.value = g.id_genero;
      opcao.textContent = g.nome;
      selectGenero.appendChild(opcao);
    }

    const resAutores = await pedidoApi('/autores?limit=50');
    for (let i = 0; i < resAutores.dados.length; i++) {
      const a = resAutores.dados[i];
      const opcao = document.createElement('option');
      opcao.value = a.id_autor;
      opcao.textContent = a.nome;
      selectAutor.appendChild(opcao);
    }
  } catch (erro) {
    mostrarAviso(document.getElementById('aviso'), erro.message, 'erro');
  }
}

async function carregarLivros(pagina) {
  paginaAtual = pagina;
  const aviso = document.getElementById('aviso');
  const grelha = document.getElementById('grelha-livros');
  const paginacao = document.getElementById('paginacao');
  mostrarAviso(aviso, '');

  // Montar a query string com os filtros preenchidos
  const params = new URLSearchParams();
  params.set('page', String(paginaAtual));
  params.set('limit', '12');

  const q = document.getElementById('filtro-q').value.trim();
  const genero = document.getElementById('filtro-genero').value;
  const autor = document.getElementById('filtro-autor').value;
  const nota = document.getElementById('filtro-nota').value;
  const ordenar = document.getElementById('filtro-ordenar').value;

  if (q !== '') {
    params.set('q', q);
  }
  if (genero !== '') {
    params.set('genero', genero);
  }
  if (autor !== '') {
    params.set('autor', autor);
  }
  if (nota !== '') {
    params.set('classificacao_min', nota);
  }
  if (ordenar !== '') {
    params.set('ordenar', ordenar);
  }

  try {
    const resultado = await pedidoApi('/livros?' + params.toString());
    const livros = resultado.dados;
    const pag = resultado.paginacao;

    if (livros.length === 0) {
      grelha.innerHTML = '<p class="vazio">Nenhum livro encontrado com estes filtros.</p>';
      paginacao.className = 'paginacao escondido';
      return;
    }

    let html = '';
    for (let i = 0; i < livros.length; i++) {
      const livro = livros[i];

      // Juntar nomes dos autores
      const nomesAutores = [];
      for (let j = 0; j < livro.autores.length; j++) {
        nomesAutores.push(escaparHtml(livro.autores[j].nome));
      }
      let textoAutores = 'Autor desconhecido';
      if (nomesAutores.length > 0) {
        textoAutores = nomesAutores.join(', ');
      }

      // Criar etiquetas (badges) dos géneros
      let htmlGeneros = '';
      for (let j = 0; j < livro.generos.length; j++) {
        htmlGeneros += '<span class="badge">' + escaparHtml(livro.generos[j].nome) + '</span>';
      }

      let textoNota = 'Sem notas';
      if (livro.total_criticas > 0) {
        textoNota = '★ ' + livro.classificacao_media.toFixed(1) + ' (' + livro.total_criticas + ')';
      }

      let textoAno = '';
      if (livro.ano_publicacao) {
        textoAno = String(livro.ano_publicacao);
      }

      html +=
        '<article class="card-livro">' +
        '<a href="/livro.html?id=' + livro.id_livro + '">' +
        '<img class="card-capa" src="' + capaDoLivro(livro.capa_url) + '" alt="Capa de ' + escaparHtml(livro.titulo) + '" onerror="this.onerror=null;this.src=\'/img/sem-capa.svg\';" />' +
        '</a>' +
        '<div class="card-corpo">' +
        '<a class="card-titulo" href="/livro.html?id=' + livro.id_livro + '">' + escaparHtml(livro.titulo) + '</a>' +
        '<div class="card-autores">' + textoAutores + '</div>' +
        '<div class="badges">' + htmlGeneros + '</div>' +
        '<div class="card-rodape">' +
        '<span class="nota">' + textoNota + '</span>' +
        '<span>' + textoAno + '</span>' +
        '</div>' +
        '</div>' +
        '</article>';
    }

    grelha.innerHTML = html;

    // Atualizar botões de paginação
    paginacao.className = 'paginacao';
    document.getElementById('texto-pagina').textContent =
      'Página ' + pag.pagina + ' de ' + pag.total_paginas + ' (' + pag.total + ' livros)';
    document.getElementById('btn-anterior').disabled = pag.pagina <= 1;
    document.getElementById('btn-seguinte').disabled = pag.pagina >= pag.total_paginas;
  } catch (erro) {
    mostrarAviso(aviso, erro.message, 'erro');
  }
}

document.addEventListener('DOMContentLoaded', async function () {
  montarNavegacao('catalogo');
  await carregarFiltros();
  await carregarLivros(1);

  document.getElementById('form-filtros').addEventListener('submit', function (evento) {
    evento.preventDefault();
    carregarLivros(1);
  });

  document.getElementById('btn-anterior').addEventListener('click', function () {
    if (paginaAtual > 1) {
      carregarLivros(paginaAtual - 1);
    }
  });

  document.getElementById('btn-seguinte').addEventListener('click', function () {
    carregarLivros(paginaAtual + 1);
  });
});
