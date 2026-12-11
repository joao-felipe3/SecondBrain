// Substitui `mongodb/lib/runtime_adapters` só nos testes. O driver 7 carrega o `os` com `import()` dinâmico, que o Jest
// não executa sem `--experimental-vm-modules`: a identificação do cliente saía vazia e o servidor recusava a conexão.
const os = require('os');

exports.resolveRuntimeAdapters = async (options) => ({ os: options.runtimeAdapters?.os ?? os });
