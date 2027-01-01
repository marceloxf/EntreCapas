const adminService = require('../services/adminService');

async function resumo(req, res, next) {
  try {
    const dados = await adminService.obterResumo();
    return res.status(200).json(dados);
  } catch (erro) {
    return next(erro);
  }
}

async function listarUtilizadores(req, res, next) {
  try {
    const dados = await adminService.listarUtilizadores();
    return res.status(200).json(dados);
  } catch (erro) {
    return next(erro);
  }
}

async function alterarPerfil(req, res, next) {
  try {
    const resultado = await adminService.alterarPerfil(
      req.params.id,
      req.utilizador.id,
      req.body
    );
    return res.status(200).json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

module.exports = {
  resumo,
  listarUtilizadores,
  alterarPerfil,
};
