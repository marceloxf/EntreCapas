const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const config = require('../src/config/env');

const carregarSeed = process.argv.includes('--seed');
const pastaDb = path.join(__dirname, '..', 'database');

async function executar() {
  // Ligamos sem escolher a base de dados para a poder criar se ainda não existir.
  const ligacao = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    multipleStatements: true,
  });

  try {
    const dbNome = config.db.name.replace(/`/g, '``');
    await ligacao.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbNome}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await ligacao.query(`USE \`${dbNome}\``);

    const schemaSql = fs.readFileSync(path.join(pastaDb, 'schema.sql'), 'utf8');
    await ligacao.query(schemaSql);
    console.log('Schema aplicado com sucesso.');

    if (carregarSeed) {
      const seedSql = fs.readFileSync(path.join(pastaDb, 'seed.sql'), 'utf8');
      await ligacao.query(seedSql);
      console.log('Seed aplicado com sucesso.');
    }
  } finally {
    await ligacao.end();
  }
}

executar().catch((err) => {
  console.error('Erro ao configurar a base de dados:', err.message);
  process.exit(1);
});
