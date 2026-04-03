const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const Game = require('./public/js/game/Game');
const Player = require('./public/js/game/Player');
const createEvents = require('./events');

const app = express();
const server = http.createServer(app);

// Configuración de CORS por si acaso el cliente viene de otro origen
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// Servir archivos estáticos desde la carpeta 'public'
app.use(express.static(path.join(__dirname, 'public')));

// Estado del servidor
const players = {};
const socketIdToSocket = {};
const socketIdToPlayerName = {};
const socketIdToLastSynchronizeTime = {};
const socketIdToLatencies = {};
const socketIdToClockOffset = {};
const pendingGames = {};
const games = {};
const gameSnapshots = {};
const gameIntervalIds = {};

// Lista de colores permitidos en el lobby multijugador
const playerColorList = [
  '#BB2200', '#0022BB', '#9900FF', '#FF00FF', '#FF6600', '#009933',
  '#00FFCC', '#663300', '#FFFF47', '#00FF00', '#FFFFFF', '#999999',
  '#003366', '#CCA300', '#7ACC52', '#A37547'
];

const indexOfKeyValuePairInArray = function(arr, key, value) {
  if (!Array.isArray(arr)) return -1;
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] && arr[i][key] === value) return i;
  }
  return -1;
};

const addToPending = function(pendingGame, nickname) {
  if (!pendingGame || !nickname) return pendingGame;
  // Avoid duplicates in any of the pending/accepted/declined lists
  const alreadyInList = function(list) {
    if (!Array.isArray(list)) return false;
    return list.some((item) => item && item.nickname === nickname);
  };
  if (alreadyInList(pendingGame.pending) || alreadyInList(pendingGame.accepted) || alreadyInList(pendingGame.declined))
    return pendingGame;

  pendingGame.pending.push({ nickname: nickname });
  return pendingGame;
};

const events = createEvents(
  io,
  Game,
  Player,
  players,
  socketIdToSocket,
  socketIdToPlayerName,
  socketIdToLastSynchronizeTime,
  socketIdToLatencies,
  socketIdToClockOffset,
  pendingGames,
  playerColorList,
  games,
  gameSnapshots,
  gameIntervalIds,
  indexOfKeyValuePairInArray,
  addToPending
);

io.on('connection', (socket) => {
  console.log('Nuevo intento de conexión:', socket.id);
  socketIdToSocket[socket.id] = socket;

  // Enviar estado inicial al cliente para que tenga información de sesión
  events.getNumPlayersOnline(socket);

  socket.on('synchronizeTime', (clientTime) => events.synchronizeTime(socket, clientTime));
  socket.on('getPlayerList', () => events.getPlayerList(socket));
  socket.on('checkLogin', (nickname) => events.checkLogin(socket, nickname));
  socket.on('sendMessage', (message) => events.sendMessage(socket, message));

  socket.on('createMultiplayer', () => events.createMultiplayer(socket));
  socket.on('getPlayersInGameUpdate', (fromNickname) => events.getPlayersInGameUpdate(socket, fromNickname));
  socket.on('invitePlayer', (nickname) => events.invitePlayer(socket, nickname));
  socket.on('acceptInvite', (nickname) => events.acceptInvite(socket, nickname));
  socket.on('declineInvite', (nickname) => events.declineInvite(socket, nickname));
  socket.on('changeDifficulty', (difficulty) => events.changeDifficulty(socket, difficulty));
  socket.on('changeColor', (hostNickname, color) => events.changeColor(socket, hostNickname, color));
  socket.on('startGame', () => events.startGame(socket));

  socket.on('changeDirection', (hostNickname, direction, path, timestamp) =>
    events.changeDirection(socket, hostNickname, direction, path, timestamp)
  );
  socket.on('playerDied', (hostNickname, path) => events.playerDied(socket, hostNickname, path));

  socket.on('pingIn', () => events.pingIn(socket));

  socket.on('disconnect', () => events.disconnect(socket));
});

// Capturar errores del servidor (como puerto ocupado)
server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') {
        console.error('Error: El puerto 3000 ya está siendo usado por otro programa.');
    } else {
        console.error('Error en el servidor:', e);
    }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
    console.log(`>>> Servidor listo en http://localhost:${PORT}`);
});