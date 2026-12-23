-- Schema da base de dados EntreCapas (13 tabelas, fiel ao DER)
-- Nomes em minúsculas para compatibilidade entre Windows e MySQL em Docker/Linux.

CREATE TABLE IF NOT EXISTS utilizadores (
  id_utilizador INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NULL,
  oauth_provider VARCHAR(40) NULL,
  oauth_id VARCHAR(120) NULL,
  perfil ENUM('leitor', 'administrador') NOT NULL DEFAULT 'leitor',
  data_registo DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS livros (
  id_livro INT AUTO_INCREMENT PRIMARY KEY,
  titulo VARCHAR(255) NOT NULL,
  isbn VARCHAR(20) NOT NULL UNIQUE,
  ano_publicacao INT NULL,
  sinopse TEXT NULL,
  num_paginas INT NULL,
  capa_url VARCHAR(500) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS autores (
  id_autor INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(160) NOT NULL,
  biografia TEXT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS generos (
  id_genero INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(80) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS livro_autor (
  id_livro INT NOT NULL,
  id_autor INT NOT NULL,
  PRIMARY KEY (id_livro, id_autor),
  FOREIGN KEY (id_livro) REFERENCES livros(id_livro) ON DELETE CASCADE,
  FOREIGN KEY (id_autor) REFERENCES autores(id_autor) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS livro_genero (
  id_livro INT NOT NULL,
  id_genero INT NOT NULL,
  PRIMARY KEY (id_livro, id_genero),
  FOREIGN KEY (id_livro) REFERENCES livros(id_livro) ON DELETE CASCADE,
  FOREIGN KEY (id_genero) REFERENCES generos(id_genero) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS criticas (
  id_critica INT AUTO_INCREMENT PRIMARY KEY,
  id_utilizador INT NOT NULL,
  id_livro INT NOT NULL,
  classificacao TINYINT NOT NULL CHECK (classificacao BETWEEN 1 AND 5),
  texto TEXT NULL,
  data_criacao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_critica_utilizador_livro (id_utilizador, id_livro),
  FOREIGN KEY (id_utilizador) REFERENCES utilizadores(id_utilizador) ON DELETE CASCADE,
  FOREIGN KEY (id_livro) REFERENCES livros(id_livro) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS estantes (
  id_estante INT AUTO_INCREMENT PRIMARY KEY,
  id_utilizador INT NOT NULL,
  nome VARCHAR(100) NOT NULL,
  tipo ENUM('quero_ler', 'a_ler', 'lido', 'personalizada') NOT NULL DEFAULT 'personalizada',
  FOREIGN KEY (id_utilizador) REFERENCES utilizadores(id_utilizador) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS estante_livro (
  id_estante INT NOT NULL,
  id_livro INT NOT NULL,
  data_adicao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_estante, id_livro),
  FOREIGN KEY (id_estante) REFERENCES estantes(id_estante) ON DELETE CASCADE,
  FOREIGN KEY (id_livro) REFERENCES livros(id_livro) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS clubes (
  id_clube INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(150) NOT NULL,
  descricao TEXT NULL,
  id_criador INT NOT NULL,
  id_livro_atual INT NULL,
  data_criacao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_criador) REFERENCES utilizadores(id_utilizador) ON DELETE CASCADE,
  FOREIGN KEY (id_livro_atual) REFERENCES livros(id_livro) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS clube_membros (
  id_clube INT NOT NULL,
  id_utilizador INT NOT NULL,
  cargo ENUM('criador', 'moderador', 'membro') NOT NULL DEFAULT 'membro',
  data_adesao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_clube, id_utilizador),
  FOREIGN KEY (id_clube) REFERENCES clubes(id_clube) ON DELETE CASCADE,
  FOREIGN KEY (id_utilizador) REFERENCES utilizadores(id_utilizador) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mensagens_clube (
  id_mensagem INT AUTO_INCREMENT PRIMARY KEY,
  id_clube INT NOT NULL,
  id_utilizador INT NOT NULL,
  conteudo TEXT NOT NULL,
  data_envio DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_clube) REFERENCES clubes(id_clube) ON DELETE CASCADE,
  FOREIGN KEY (id_utilizador) REFERENCES utilizadores(id_utilizador) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessoes_leitura (
  id_sessao INT AUTO_INCREMENT PRIMARY KEY,
  id_clube INT NOT NULL,
  id_livro INT NOT NULL,
  titulo_sessao VARCHAR(160) NOT NULL,
  data_hora DATETIME NOT NULL,
  link_ou_local VARCHAR(255) NULL,
  FOREIGN KEY (id_clube) REFERENCES clubes(id_clube) ON DELETE CASCADE,
  FOREIGN KEY (id_livro) REFERENCES livros(id_livro) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
