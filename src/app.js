const path = require('path');
const express = require('express');
const cors = require('cors');
const { rotaNaoEncontrada, tratarErros } = require('./middlewares/erros');
const { configurarSwagger } = require('./config/swagger');
const authRoutes = require('./routes/authRoutes');
const autorRoutes = require('./routes/autorRoutes');
const generoRoutes = require('./routes/generoRoutes');
const livroRoutes = require('./routes/livroRoutes');
const criticaRoutes = require('./routes/criticaRoutes');
const estanteRoutes = require('./routes/estanteRoutes');
const clubeRoutes = require('./routes/clubeRoutes');
const adminRoutes = require('./routes/adminRoutes');

const app = express();

// Middlewares base
app.use(cors());
app.use(express.json());

// Ficheiros estáticos do frontoffice e backoffice (HTML/CSS/JS)
app.use(express.static(path.join(__dirname, '..', 'public')));

// Endpoint simples para confirmar que o servidor está online.
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    aplicacao: 'EntreCapas',
    timestamp: new Date().toISOString(),
  });
});

// Rotas da API
app.use('/api/auth', authRoutes);
app.use('/api/autores', autorRoutes);
app.use('/api/generos', generoRoutes);
app.use('/api/livros', livroRoutes);
app.use('/api/criticas', criticaRoutes);
app.use('/api/estantes', estanteRoutes);
app.use('/api/clubes', clubeRoutes);
app.use('/api/admin', adminRoutes);

// Documentação interativa da API (Swagger / OpenAPI)
configurarSwagger(app);

// Qualquer outro caminho dentro de /api devolve 404 em JSON.
app.use('/api', rotaNaoEncontrada);

// Tratamento centralizado de erros.
app.use(tratarErros);

module.exports = app;
