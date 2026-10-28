// PM2: mantiene la API encendida y la reinicia si se cae o si la VM se reinicia.
// Una sola instancia: Socket.IO guarda las salas en memoria.
module.exports = {
  apps: [
    {
      name: 'noraweb-api',
      cwd: '/srv/noraweb/backend',
      script: 'src/server.js',
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '400M',
      env: { NODE_ENV: 'production', TZ: 'America/Lima' },
      time: true,
    },
  ],
};
