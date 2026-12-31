// Página de detalhe do livro, gestão rápida de estante e críticas

let idLivroAtual = null;
let idMinhaCritica = null;

function lerIdLivroUrl() {
  const params = new URLSearchParams(window.location.search);
  return Number(params.get('id'));
}

async function carregarLivro() {
  const container = document.getElementById('detalhe-livro');
  const livro = await pedidoApi('/livros/' + idLivroAtual);

  const nomesAutores = [];
  for (let i = 0; i < livro.autores.length; i++) {
    nomesAutores.push(escaparHtml(livro.autores[i].nome));
  }
  let textoAutores = 'Autor desconhecido';
  if (nomesAutores.length > 0) {
    textoAutores = nomesAutores.join(', ');
  }

  let htmlGeneros = '';
  for (let i = 0; i < livro.generos.length; i++) {
    htmlGeneros += '<span class="badge">' + escaparHtml(livro.generos[i].nome) + '</span>';
  }

  let textoNota = 'Ainda sem avaliações';
  if (livro.total_criticas > 0) {
    textoNota = '★ ' + livro.classificacao_media.toFixed(1) + ' (' + livro.total_criticas + ' críticas)';
  }

  let ano = '—';
  if (livro.ano_publicacao) {
    ano = String(livro.ano_publicacao);
  }

  let paginas = '—';
  if (livro.num_paginas) {
    paginas = String(livro.num_paginas) + ' páginas';
  }

  let sinopse = 'Sem sinopse disponível.';
  if (livro.sinopse) {
    sinopse = escaparHtml(livro.sinopse);
  }

  container.innerHTML =
    '<div class="detalhe-livro">' +
    '<img class="detalhe-capa" src="' + capaDoLivro(livro.capa_url) + '" alt="Capa de ' + escaparHtml(livro.titulo) + '" onerror="this.onerror=null;this.src=\'/img/sem-capa.svg\';" />' +
    '<div>' +
    '<h1>' + escaparHtml(livro.titulo) + '</h1>' +
    '<p class="subtitulo">' + textoAutores + '</p>' +
    '<div class="meta-livro">' +
    '<span class="nota">' + textoNota + '</span>' +
    '<span>ISBN: ' + escaparHtml(livro.isbn) + '</span>' +
    '<span>Ano: ' + ano + '</span>' +
    '<span>' + paginas + '</span>' +
    '</div>' +
    '<div class="badges" style="margin-bottom: 12px;">' + htmlGeneros + '</div>' +
    '<p class="sinopse">' + sinopse + '</p>' +
    '</div>' +
    '</div>';

  document.title = livro.titulo + ' — EntreCapas';
}

async function carregarEstantesSelect() {
  const utilizador = obterUtilizador();
  if (!utilizador) {
    return;
  }

  const zona = document.getElementById('zona-estante');
  const select = document.getElementById('select-estante');
  const res = await pedidoApi('/estantes');

  let html = '';
  for (let i = 0; i < res.dados.length; i++) {
    const e = res.dados[i];
    html += '<option value="' + e.id_estante + '">' + escaparHtml(e.nome) + '</option>';
  }
  select.innerHTML = html;
  zona.className = 'cartao';
}

async function carregarCriticas() {
  const utilizador = obterUtilizador();
  const res = await pedidoApi('/criticas/livro/' + idLivroAtual + '?limit=50');
  const resumo = document.getElementById('resumo-criticas');
  const lista = document.getElementById('lista-criticas');

  if (res.total_criticas > 0) {
    resumo.textContent = 'Classificação média: ★ ' + res.classificacao_media.toFixed(1) + ' (' + res.total_criticas + ' críticas)';
  } else {
    resumo.textContent = 'Este livro ainda não tem críticas. Sê o primeiro a avaliar!';
  }

  // Verificar se o utilizador autenticado já escreveu uma crítica neste livro
  idMinhaCritica = null;
  if (utilizador) {
    for (let i = 0; i < res.dados.length; i++) {
      if (res.dados[i].id_utilizador === utilizador.id_utilizador) {
        idMinhaCritica = res.dados[i].id_critica;
        document.getElementById('critica-nota').value = String(res.dados[i].classificacao);
        document.getElementById('critica-texto').value = res.dados[i].texto || '';
        break;
      }
    }

    if (idMinhaCritica) {
      document.getElementById('titulo-form-critica').textContent = 'Editar a minha crítica';
      document.getElementById('btn-guardar-critica').textContent = 'Guardar alterações';
    } else {
      document.getElementById('titulo-form-critica').textContent = 'Escrever uma crítica';
      document.getElementById('btn-guardar-critica').textContent = 'Publicar crítica';
    }
  }

  if (res.dados.length === 0) {
    lista.innerHTML = '<p class="vazio">Ainda não existem críticas para mostrar.</p>';
    return;
  }

  let html = '';
  for (let i = 0; i < res.dados.length; i++) {
    const c = res.dados[i];
    const podeApagar =
      utilizador && (utilizador.id_utilizador === c.id_utilizador || utilizador.perfil === 'administrador');

    let btnApagar = '';
    if (podeApagar) {
      btnApagar =
        '<button type="button" class="btn btn-perigo btn-pequeno btn-apagar-critica" data-id="' + c.id_critica + '">Apagar</button>';
    }

    let textoHtml = '';
    if (c.texto) {
      textoHtml = '<p>' + escaparHtml(c.texto) + '</p>';
    }

    html +=
      '<div class="item-critica">' +
      '<div class="critica-topo">' +
      '<div><strong>' + escaparHtml(c.nome_utilizador) + '</strong> · <span class="nota">★ ' + c.classificacao + '/5</span></div>' +
      '<div class="linha-inline"><span class="subtitulo">' + formatarData(c.data_criacao) + '</span>' + btnApagar + '</div>' +
      '</div>' +
      textoHtml +
      '</div>';
  }

  lista.innerHTML = html;

  const botoes = document.querySelectorAll('.btn-apagar-critica');
  for (let i = 0; i < botoes.length; i++) {
    botoes[i].addEventListener('click', async function () {
      const idCritica = this.getAttribute('data-id');
      try {
        await pedidoApi('/criticas/' + idCritica, { method: 'DELETE' });
        document.getElementById('critica-texto').value = '';
        await carregarLivro();
        await carregarCriticas();
        mostrarAviso(document.getElementById('aviso'), 'Crítica removida com sucesso.', 'sucesso');
      } catch (erro) {
        mostrarAviso(document.getElementById('aviso'), erro.message, 'erro');
      }
    });
  }
}

document.addEventListener('DOMContentLoaded', async function () {
  montarNavegacao('catalogo');
  const aviso = document.getElementById('aviso');
  idLivroAtual = lerIdLivroUrl();

  if (!Number.isInteger(idLivroAtual) || idLivroAtual <= 0) {
    mostrarAviso(aviso, 'Livro inválido.', 'erro');
    return;
  }

  const utilizador = obterUtilizador();
  if (utilizador) {
    document.getElementById('zona-form-critica').className = '';
  } else {
    document.getElementById('aviso-login-critica').className = 'aviso aviso-info';
  }

  try {
    await carregarLivro();
    await carregarEstantesSelect();
    await carregarCriticas();
  } catch (erro) {
    mostrarAviso(aviso, erro.message, 'erro');
  }

  document.getElementById('form-estante').addEventListener('submit', async function (evento) {
    evento.preventDefault();
    const idEstante = document.getElementById('select-estante').value;
    try {
      await pedidoApi('/estantes/' + idEstante + '/livros', {
        method: 'POST',
        body: { id_livro: idLivroAtual },
      });
      mostrarAviso(aviso, 'Livro guardado na estante!', 'sucesso');
    } catch (erro) {
      mostrarAviso(aviso, erro.message, 'erro');
    }
  });

  document.getElementById('form-critica').addEventListener('submit', async function (evento) {
    evento.preventDefault();
    const classificacao = Number(document.getElementById('critica-nota').value);
    const texto = document.getElementById('critica-texto').value.trim();

    try {
      if (idMinhaCritica) {
        await pedidoApi('/criticas/' + idMinhaCritica, {
          method: 'PUT',
          body: { classificacao: classificacao, texto: texto },
        });
        mostrarAviso(aviso, 'Crítica atualizada!', 'sucesso');
      } else {
        await pedidoApi('/criticas', {
          method: 'POST',
          body: { id_livro: idLivroAtual, classificacao: classificacao, texto: texto },
        });
        mostrarAviso(aviso, 'Crítica publicada!', 'sucesso');
      }
      await carregarLivro();
      await carregarCriticas();
    } catch (erro) {
      mostrarAviso(aviso, erro.message, 'erro');
    }
  });
});
