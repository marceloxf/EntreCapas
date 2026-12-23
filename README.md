# EntreCapas

Plataforma web e API REST para gestão de um clube de leitura, desenvolvida no âmbito da unidade curricular de **Programação e Integração de Serviços** (CTeSP – TPSI, Escola Superior Politécnica de Setúbal).

## Funcionalidades Principais (previstas)

- Autenticação com JWT e Google OAuth 2.0
- Gestão (CRUD) de livros, autores, géneros, críticas e clubes de leitura
- Pesquisa e importação de livros por ISBN através da Open Library API
- Estantes pessoais (*Quero ler*, *A ler*, *Lido*) e listas personalizadas
- Sessões de leitura e chat em tempo real por clube (Socket.IO)
- Documentação da API com OpenAPI/Swagger em `/api-docs`
- Frontoffice e backoffice separados (HTML, CSS e JavaScript via Fetch API)

## Requisitos

- **Node.js** 18 ou superior
- **MySQL** 8 (ex.: via XAMPP, instalação local ou Docker)

## Instalação

```bash
npm install
```

Copia o ficheiro `.env.example` para `.env` e ajusta as variáveis de ambiente (especialmente os dados de ligação ao MySQL e o `JWT_SECRET`):

```bash
cp .env.example .env
```

## Base de dados (MySQL)

Com Docker:

```bash
docker compose up -d
npm run db:seed
```

Para aplicar apenas a estrutura das tabelas (sem dados iniciais), usa `npm run db:schema`.

Contas de desenvolvimento criadas pelo `seed.sql`:
- **Administrador:** `admin@entrecapas.pt` / `Admin123!`
- **Leitor:** `leitor@entrecapas.pt` / `Leitor123!`

## Execução

```bash
# Desenvolvimento (reinicia automaticamente ao guardar ficheiros)
npm run dev

# Produção
npm start
```

Depois de arrancar, o servidor fica disponível em `http://localhost:3000`.
Podes testar o estado do servidor em `GET http://localhost:3000/api/health`.
