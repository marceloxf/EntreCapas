// Página de detalhe de um clube: livro atual, membros, sessões e chat em tempo real (Socket.IO)

let idClubeAtual = null;
let socket = null;
let timerEscrever = null;
let souMembro = false;
let souGestor = false;

function lerIdClubeUrl() {
  const params = new URLSearchParams(window.location.search);
  return Number(params.get('id'));
}

function adicionarMensagemAoChat(msg) {
  const caixa = document.getElementById('chat-mensagens');
  const utilizador = obterUtilizador();
  const ehMinha = utilizador && utilizador.id_utilizador === msg.id_utilizador;

  const div = document.createElement('div');
  div.className = ehMinha ? 'mensagem-item mensagem-minha' : 'mensagem-item';
  div.innerHTML =
    '<div class="mensagem-meta"><strong>' +
    escaparHtml(msg.nome_utilizador) +
    '</strong> · ' +
    formatarData(msg.data_envio) +
    '</div>' +
    '<div>' +
    escaparHtml(msg.conteudo) +
    '</div>';

  caixa.appendChild(div);
  caixa.scrollTop = caixa.scrollHeight;
}

function mostrarNotificacao(texto) {
  const lista = document.getElementById('notificacoes-lista');
  const div = document.createElement('div');
  div.className = 'aviso aviso-info';
  div.style.marginBottom = '0';
  div.textContent = texto;
  lista.prepend(div);
}

function atualizarListaOnline(utilizadores) {
  const lista = document.getElementById('lista-online');
  if (!utilizadores || utilizadores.length === 0) {
    lista.innerHTML = '<li class="vazio">Ninguém online neste momento.</li>';
    return;
  }

  let html = '';
  for (let i = 0; i < utilizadores.length; i++) {
    html +=
      '<li class="item-lista"><span><span class="ponto-online"></span>' +
      escaparHtml(utilizadores[i].nome) +
      '</span></li>';
  }
  lista.innerHTML = html;
}

async function carregarOpcoesLivros(idLivroAtual) {
  const selectClube = document.getElementById('select-livro-clube');
  const selectSessao = document.getElementById('sessao-livro');
  const res = await pedidoApi('/livros?limit=50');

  selectClube.innerHTML = '<option value="">Sem livro</option>';
  selectSessao.innerHTML = '';

  for (let i = 0; i < res.dados.length; i++) {
    const l = res.dados[i];

    const op1 = document.createElement('option');
    op1.value = l.id_livro;
    op1.textContent = l.titulo;
    if (idLivroAtual && l.id_livro === idLivroAtual) {
      op1.selected = true;
    }
    selectClube.appendChild(op1);

    const op2 = document.createElement('option');
    op2.value = l.id_livro;
    op2.textContent = l.titulo;
    if (idLivroAtual && l.id_livro === idLivroAtual) {
      op2.selected = true;
    }
    selectSessao.appendChild(op2);
  }
}

async function carregarClube() {
  const utilizador = obterUtilizador();
  const clube = await pedidoApi('/clubes/' + idClubeAtual);

  document.title = clube.nome + ' — EntreCapas';

  // Saber se o utilizador autenticado é membro e/ou gestor do clube
  souMembro = false;
  souGestor = false;
  let souCriador = false;

  if (utilizador) {
    if (utilizador.perfil === 'administrador' || clube.id_criador === utilizador.id_utilizador) {
      souGestor = true;
    }
    if (clube.id_criador === utilizador.id_utilizador) {
      souCriador = true;
    }
    for (let i = 0; i < clube.membros.length; i++) {
      const m = clube.membros[i];
      if (m.id_utilizador === utilizador.id_utilizador) {
        souMembro = true;
        if (m.cargo === 'criador' || m.cargo === 'moderador') {
          souGestor = true;
        }
      }
    }
  }

  // Cabeçalho do clube + botão aderir/sair
  let botoes = '';
  if (utilizador) {
    if (!souMembro) {
      botoes = '<button type="button" id="btn-aderir" class="btn btn-destaque">Aderir ao clube</button>';
    } else if (!souCriador) {
      botoes = '<button type="button" id="btn-sair-clube" class="btn btn-secundario">Sair do clube</button>';
    }
  }

  let desc = 'Sem descrição.';
  if (clube.descricao) {
    desc = escaparHtml(clube.descricao);
  }

  document.getElementById('cabecalho-clube').innerHTML =
    '<div class="topo-pagina" style="margin-bottom: 0;">' +
    '<div><h1>' + escaparHtml(clube.nome) + '</h1><p class="subtitulo">' + desc + '</p></div>' +
    '<div>' + botoes + '</div>' +
    '</div>';

  const btnAderir = document.getElementById('btn-aderir');
  if (btnAderir) {
    btnAderir.addEventListener('click', async function () {
      try {
        await pedidoApi('/clubes/' + idClubeAtual + '/aderir', { method: 'POST' });
        await carregarClube();
        await iniciarChat();
      } catch (erro) {
        mostrarAviso(document.getElementById('aviso'), erro.message, 'erro');
      }
    });
  }

  const btnSair = document.getElementById('btn-sair-clube');
  if (btnSair) {
    btnSair.addEventListener('click', async function () {
      try {
        await pedidoApi('/clubes/' + idClubeAtual + '/sair', { method: 'DELETE' });
        if (socket) {
          socket.disconnect();
          socket = null;
        }
        await carregarClube();
        configurarVisibilidadeChat();
      } catch (erro) {
        mostrarAviso(document.getElementById('aviso'), erro.message, 'erro');
      }
    });
  }

  // Livro em discussão
  const livroDiv = document.getElementById('livro-atual');
  if (clube.livro_atual) {
    livroDiv.innerHTML =
      '<div style="text-align: center;">' +
      '<a href="/livro.html?id=' + clube.livro_atual.id_livro + '">' +
      '<img src="' + capaDoLivro(clube.livro_atual.capa_url) + '" alt="Capa" style="width: 140px; border-radius: 7px; border: 1px solid var(--borda);" onerror="this.onerror=null;this.src=\'/img/sem-capa.svg\';" />' +
      '</a>' +
      '<p style="margin-top: 8px; font-weight: 600;"><a href="/livro.html?id=' + clube.livro_atual.id_livro + '">' +
      escaparHtml(clube.livro_atual.titulo) +
      '</a></p></div>';
  } else {
    livroDiv.innerHTML = '<p class="vazio">Nenhum livro em discussão definido.</p>';
  }

  // Lista de membros
  let htmlMembros = '';
  for (let i = 0; i < clube.membros.length; i++) {
    const m = clube.membros[i];
    htmlMembros +=
      '<li class="item-lista">' +
      '<span>' + escaparHtml(m.nome) + '</span>' +
      '<span class="badge badge-verde">' + escaparHtml(m.cargo) + '</span>' +
      '</li>';
  }
  document.getElementById('lista-membros').innerHTML = htmlMembros;

  // Lista de sessões
  const sessoesDiv = document.getElementById('lista-sessoes');
  if (clube.sessoes.length === 0) {
    sessoesDiv.innerHTML = '<p class="vazio">Nenhuma sessão agendada.</p>';
  } else {
    let htmlSessoes = '<ul class="lista-simples">';
    for (let i = 0; i < clube.sessoes.length; i++) {
      const s = clube.sessoes[i];
      let local = 'Local por definir';
      if (s.link_ou_local) {
        local = escaparHtml(s.link_ou_local);
      }

      let btnApagar = '';
      if (souGestor) {
        btnApagar =
          '<button type="button" class="btn btn-perigo btn-pequeno btn-apagar-sessao" data-id="' + s.id_sessao + '">Apagar</button>';
      }

      htmlSessoes +=
        '<li class="item-lista" style="align-items: flex-start;">' +
        '<div><strong>' + escaparHtml(s.titulo_sessao) + '</strong><br />' +
        '<span class="subtitulo">' + formatarData(s.data_hora) + ' · ' + local + ' · ' + escaparHtml(s.titulo_livro) + '</span></div>' +
        btnApagar +
        '</li>';
    }
    htmlSessoes += '</ul>';
    sessoesDiv.innerHTML = htmlSessoes;

    const botoesApagar = document.querySelectorAll('.btn-apagar-sessao');
    for (let i = 0; i < botoesApagar.length; i++) {
      botoesApagar[i].addEventListener('click', async function () {
        const idSessao = this.getAttribute('data-id');
        try {
          await pedidoApi('/clubes/' + idClubeAtual + '/sessoes/' + idSessao, { method: 'DELETE' });
          await carregarClube();
        } catch (erro) {
          mostrarAviso(document.getElementById('aviso'), erro.message, 'erro');
        }
      });
    }
  }

  // Mostrar controlos de gestor
  if (souGestor) {
    document.getElementById('form-livro-atual').className = '';
    document.getElementById('form-sessao').className = '';
    await carregarOpcoesLivros(clube.id_livro_atual);
  } else {
    document.getElementById('form-livro-atual').className = 'escondido';
    document.getElementById('form-sessao').className = 'escondido';
  }

  configurarVisibilidadeChat();
}

function configurarVisibilidadeChat() {
  const utilizador = obterUtilizador();
  const bloqueado = document.getElementById('zona-chat-bloqueado');
  const zonaChat = document.getElementById('zona-chat');

  if (!utilizador) {
    zonaChat.className = 'escondido';
    bloqueado.className = 'aviso aviso-info';
    bloqueado.innerHTML = '<a href="/login.html">Inicia sessão</a> e adere ao clube para entrar no chat em tempo real.';
    return;
  }

  const podeVerChat = souMembro || utilizador.perfil === 'administrador';
  if (!podeVerChat) {
    zonaChat.className = 'escondido';
    bloqueado.className = 'aviso aviso-info';
    bloqueado.textContent = 'Clica em "Aderir ao clube" para acederes ao chat em tempo real.';
    return;
  }

  bloqueado.className = 'aviso aviso-info escondido';
  zonaChat.className = '';
}

async function iniciarChat() {
  const utilizador = obterUtilizador();
  const token = obterToken();
  if (!utilizador || !token) {
    return;
  }
  if (!souMembro && utilizador.perfil !== 'administrador') {
    return;
  }

  // Carregar histórico de mensagens guardadas no MySQL
  const caixa = document.getElementById('chat-mensagens');
  caixa.innerHTML = '';
  const hist = await pedidoApi('/clubes/' + idClubeAtual + '/mensagens?limit=50');
  for (let i = 0; i < hist.dados.length; i++) {
    adicionarMensagemAoChat(hist.dados[i]);
  }

  if (socket) {
    socket.disconnect();
  }

  // Ligar ao Socket.IO com o nosso JWT
  socket = io({ auth: { token: token } });

  socket.on('connect', function () {
    socket.emit('clube:entrar', { id_clube: idClubeAtual });
  });

  socket.on('clube:online', function (dados) {
    atualizarListaOnline(dados.utilizadores);
  });

  socket.on('clube:mensagem', function (mensagem) {
    adicionarMensagemAoChat(mensagem);
  });

  socket.on('clube:escrever', function (dados) {
    const el = document.getElementById('chat-escrever');
    if (dados.a_escrever) {
      el.textContent = dados.nome + ' está a escrever...';
    } else {
      el.textContent = '';
    }
  });

  socket.on('clube:notificacao', function (notif) {
    mostrarNotificacao(notif.mensagem);
    if (notif.tipo === 'novo_membro' || notif.tipo === 'livro_atualizado' || notif.tipo === 'nova_sessao') {
      carregarClube();
    }
  });

  socket.on('clube:erro', function (dados) {
    mostrarAviso(document.getElementById('aviso'), dados.erro, 'erro');
  });
}

document.addEventListener('DOMContentLoaded', async function () {
  montarNavegacao('clubes');
  const aviso = document.getElementById('aviso');
  idClubeAtual = lerIdClubeUrl();

  if (!Number.isInteger(idClubeAtual) || idClubeAtual <= 0) {
    mostrarAviso(aviso, 'Clube inválido.', 'erro');
    return;
  }

  try {
    await carregarClube();
    await iniciarChat();
  } catch (erro) {
    mostrarAviso(aviso, erro.message, 'erro');
  }

  // Enviar mensagem pelo Socket.IO
  document.getElementById('form-mensagem').addEventListener('submit', function (evento) {
    evento.preventDefault();
    const input = document.getElementById('input-mensagem');
    const conteudo = input.value.trim();
    if (conteudo === '' || !socket) {
      return;
    }

    socket.emit('clube:mensagem', { id_clube: idClubeAtual, conteudo: conteudo });
    socket.emit('clube:escrever', { id_clube: idClubeAtual, a_escrever: false });
    input.value = '';
  });

  // Avisar os outros membros que estamos a escrever
  document.getElementById('input-mensagem').addEventListener('input', function () {
    if (!socket) {
      return;
    }
    socket.emit('clube:escrever', { id_clube: idClubeAtual, a_escrever: true });
    clearTimeout(timerEscrever);
    timerEscrever = setTimeout(function () {
      if (socket) {
        socket.emit('clube:escrever', { id_clube: idClubeAtual, a_escrever: false });
      }
    }, 1500);
  });

  // Atualizar livro atual
  document.getElementById('form-livro-atual').addEventListener('submit', async function (evento) {
    evento.preventDefault();
    const valor = document.getElementById('select-livro-clube').value;
    let idLivro = null;
    if (valor !== '') {
      idLivro = Number(valor);
    }

    try {
      await pedidoApi('/clubes/' + idClubeAtual + '/livro', {
        method: 'PATCH',
        body: { id_livro: idLivro },
      });
      await carregarClube();
      mostrarAviso(aviso, 'Livro em discussão atualizado!', 'sucesso');
    } catch (erro) {
      mostrarAviso(aviso, erro.message, 'erro');
    }
  });

  // Agendar nova sessão
  document.getElementById('form-sessao').addEventListener('submit', async function (evento) {
    evento.preventDefault();
    const titulo = document.getElementById('sessao-titulo').value.trim();
    const dataHora = document.getElementById('sessao-data').value;
    const link = document.getElementById('sessao-local').value.trim();
    const idLivro = Number(document.getElementById('sessao-livro').value);

    try {
      await pedidoApi('/clubes/' + idClubeAtual + '/sessoes', {
        method: 'POST',
        body: {
          titulo_sessao: titulo,
          data_hora: dataHora,
          link_ou_local: link,
          id_livro: idLivro,
        },
      });
      document.getElementById('sessao-titulo').value = '';
      document.getElementById('sessao-local').value = '';
      await carregarClube();
      mostrarAviso(aviso, 'Sessão agendada!', 'sucesso');
    } catch (erro) {
      mostrarAviso(aviso, erro.message, 'erro');
    }
  });
});
