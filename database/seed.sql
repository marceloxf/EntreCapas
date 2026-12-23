-- Dados iniciais de desenvolvimento para o EntreCapas (idempotente com INSERT IGNORE)
-- Contas de teste:
--   admin@entrecapas.pt  / Admin123!  (administrador)
--   leitor@entrecapas.pt / Leitor123! (leitor)

INSERT IGNORE INTO utilizadores (id_utilizador, nome, email, password_hash, perfil) VALUES
  (1, 'Administrador EntreCapas', 'admin@entrecapas.pt', '$2b$10$vYpcbWpKaoRd5XgxLq/cuu4XhTXhY4hh/gxaikuIEaCSlnrj/S/Fy', 'administrador'),
  (2, 'Mariana Costa', 'leitor@entrecapas.pt', '$2b$10$tcfHRnethWyYp1KSA9yy/.LWK2YZGYz2vl2Tnw0vmk492XtouNdqS', 'leitor');

INSERT IGNORE INTO autores (id_autor, nome, biografia) VALUES
  (1, 'José Saramago', 'Escritor português distinguido com o Prémio Nobel da Literatura em 1998.'),
  (2, 'George Orwell', 'Escritor e ensaísta britânico, autor de distopias marcantes do século XX.'),
  (3, 'Frank Herbert', 'Autor norte-americano de ficção científica, célebre pela saga Duna.'),
  (4, 'Agatha Christie', 'Escritora britânica conhecida como a rainha do romance policial.');

INSERT IGNORE INTO generos (id_genero, nome) VALUES
  (1, 'Romance'),
  (2, 'Distopia'),
  (3, 'Ficção Científica'),
  (4, 'Policial'),
  (5, 'Clássico');

INSERT IGNORE INTO livros (id_livro, titulo, isbn, ano_publicacao, sinopse, num_paginas, capa_url) VALUES
  (1, 'Ensaio sobre a Cegueira', '9789722110365', 1995, 'Uma misteriosa cegueira branca espalha-se por uma cidade e testa os limites da solidariedade humana.', 312, 'https://covers.openlibrary.org/b/isbn/9789722110365-L.jpg'),
  (2, '1984', '9780451524935', 1949, 'Num regime totalitário onde tudo é vigiado pelo Grande Irmão, Winston Smith procura preservar a verdade.', 328, 'https://covers.openlibrary.org/b/isbn/9780451524935-L.jpg'),
  (3, 'Duna', '9780441172719', 1965, 'Num planeta desértico que guarda o recurso mais valioso do universo, Paul Atreides enfrenta intrigas políticas e profecias.', 658, 'https://covers.openlibrary.org/b/isbn/9780441172719-L.jpg'),
  (4, 'Um Crime no Expresso do Oriente', '9780062693662', 1934, 'Hercule Poirot investiga um homicídio a bordo de um comboio retido pela neve.', 256, 'https://covers.openlibrary.org/b/isbn/9780062693662-L.jpg'),
  (5, 'A Quinta dos Animais', '9780451526342', 1945, 'Os animais de uma quinta rebelam-se contra os donos, mas o poder rapidamente corrompe os ideais iniciais.', 144, 'https://covers.openlibrary.org/b/isbn/9780451526342-L.jpg');

INSERT IGNORE INTO livro_autor (id_livro, id_autor) VALUES
  (1, 1),
  (2, 2),
  (3, 3),
  (4, 4),
  (5, 2);

INSERT IGNORE INTO livro_genero (id_livro, id_genero) VALUES
  (1, 1),
  (1, 5),
  (2, 2),
  (2, 5),
  (3, 3),
  (4, 4),
  (4, 5),
  (5, 2),
  (5, 5);

-- 3 estantes padrão por utilizador + 1 lista personalizada de exemplo
INSERT IGNORE INTO estantes (id_estante, id_utilizador, nome, tipo) VALUES
  (1, 1, 'Quero ler', 'quero_ler'),
  (2, 1, 'A ler', 'a_ler'),
  (3, 1, 'Lido', 'lido'),
  (4, 2, 'Quero ler', 'quero_ler'),
  (5, 2, 'A ler', 'a_ler'),
  (6, 2, 'Lido', 'lido'),
  (7, 2, 'Favoritos de 2026', 'personalizada');

INSERT IGNORE INTO estante_livro (id_estante, id_livro) VALUES
  (3, 1),
  (4, 3),
  (5, 2),
  (6, 1),
  (6, 4),
  (7, 1);

INSERT IGNORE INTO criticas (id_critica, id_utilizador, id_livro, classificacao, texto) VALUES
  (1, 1, 1, 5, 'Uma obra intensa que prende da primeira à última página.'),
  (2, 2, 1, 5, 'Escrita marcante e uma reflexão profunda sobre a natureza humana.'),
  (3, 2, 4, 4, 'Um mistério clássico muito bem construído até à revelação final.');

INSERT IGNORE INTO clubes (id_clube, nome, descricao, id_criador, id_livro_atual) VALUES
  (1, 'Leitores de Setúbal', 'Clube mensal dedicado a clássicos e ficção contemporânea.', 1, 2);

INSERT IGNORE INTO clube_membros (id_clube, id_utilizador, cargo) VALUES
  (1, 1, 'criador'),
  (1, 2, 'membro');

INSERT IGNORE INTO sessoes_leitura (id_sessao, id_clube, id_livro, titulo_sessao, data_hora, link_ou_local) VALUES
  (1, 1, 2, 'Debate sobre os capítulos 1 a 5 de 1984', '2027-01-15 19:00:00', 'Biblioteca Municipal de Setúbal');

INSERT IGNORE INTO mensagens_clube (id_mensagem, id_clube, id_utilizador, conteudo) VALUES
  (1, 1, 1, 'Bem-vindos ao clube! Este mês vamos ler 1984.'),
  (2, 1, 2, 'Já comecei o primeiro capítulo e estou a adorar o ambiente da história.');
