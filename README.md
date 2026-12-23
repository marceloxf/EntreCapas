# EntreCapas

Web platform and REST API for managing a book club, built for the **Programação e Integração de Serviços** course (CTeSP – TPSI, Escola Superior Politécnica de Setúbal).

## Tech Stack

- **Backend:** Node.js, Express
- **Database:** MySQL 8 (`mysql2`)
- **Real-time:** Socket.IO
- **Auth:** JWT (`jsonwebtoken`, `bcryptjs`) & Google OAuth 2.0
- **External API:** Open Library API
- **Docs:** OpenAPI / Swagger (`/api-docs`)
- **Frontend:** HTML, CSS, and vanilla JavaScript (Fetch API)

## Features

- User registration and authentication with JWT and Google OAuth 2.0
- Role-based access control (reader and administrator backoffice)
- CRUD management for books, authors, genres, reviews, and book clubs
- Book search and ISBN import (with covers) via Open Library API
- Personal shelves (*Quero ler*, *A ler*, *Lido*) and custom lists
- Reading sessions and real-time club chat via Socket.IO
- Interactive API documentation at `/api-docs`

## Prerequisites

- **Node.js** 18 or higher
- **MySQL** 8 (via Docker or local installation)

## Getting Started

1. **Install dependencies:**

   ```bash
   npm install
   ```

2. **Configure environment variables:**

   Copy `.env.example` to `.env` and adjust your database credentials and `JWT_SECRET`:

   ```bash
   cp .env.example .env
   ```

3. **Start MySQL and initialize the database:**

   ```bash
   docker compose up -d
   npm run db:seed
   ```

   To create only the table schema without sample data, run `npm run db:schema`.

   Default development accounts created by `seed.sql`:
   - **Admin:** `admin@entrecapas.pt` / `Admin123!`
   - **Reader:** `leitor@entrecapas.pt` / `Leitor123!`

4. **Run the server:**

   ```bash
   # Development (auto-restart on file changes)
   npm run dev

   # Production
   npm start
   ```

   The server runs at `http://localhost:3000`. Health check: `GET http://localhost:3000/api/health`.
