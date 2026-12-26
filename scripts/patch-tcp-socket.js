/**
 * Runs after every install: stops react-native-tcp-socket from closing the app on Android
 *
 * Its Java code throws when it is asked about a socket it does not hold, for example to clean up
 * after a connection that could not be made, and nothing catches that. A lost connection is
 * ordinary for a game on Wi-Fi, so such calls are ignored here instead. Sockets are also let go
 * once they are closed, or each one would keep its threads until the app ends.
 *
 * The package is pinned to one version. This stops the install if its code is not as expected.
 */

const fs = require('fs');
const path = require('path');

const FILE = path.join(
  __dirname,
  '../node_modules/react-native-tcp-socket/android/src/main/java/com/asterinet/react/tcpsocket/TcpSocketModule.java'
);
const MARK = '// Patched by scripts/patch-tcp-socket.js';

const CHANGES = [
  [
    `        TcpSocketClient socketClient = getTcpClient(cId);
        byte[] data`,
    `        TcpSocketClient socketClient = findTcpClient(cId);
        if (socketClient == null) {
            tcpEvtListener.onWritten(cId, msgId, new IOException("Socket is closed"));
            return;
        }
        byte[] data`,
  ],
  [
    `                TcpSocketClient socketClient = getTcpClient(cId);
                socketClient.destroy();`,
    `                TcpSocketClient socketClient = findTcpClient(cId);
                if (socketClient == null) return;
                socketClient.destroy();
                socketMap.remove(cId);`,
  ],
  [
    `                TcpSocketServer socketServer = getTcpServer(cId);
                socketServer.close();`,
    `                if (!(socketMap.get(cId) instanceof TcpSocketServer)) return;
                TcpSocketServer socketServer = getTcpServer(cId);
                socketServer.close();`,
  ],
  [
    `        final TcpSocketClient client = getTcpClient(cId);
        try {
            client.setNoDelay(noDelay);`,
    `        final TcpSocketClient client = findTcpClient(cId);
        if (client == null) return;
        try {
            client.setNoDelay(noDelay);`,
  ],
  [
    `        final TcpSocketClient client = getTcpClient(cId);
        try {
            client.setKeepAlive(enable, initialDelay);`,
    `        final TcpSocketClient client = findTcpClient(cId);
        if (client == null) return;
        try {
            client.setKeepAlive(enable, initialDelay);`,
  ],
  [
    `        TcpSocketClient client = getTcpClient(cId);
        client.pause();`,
    `        TcpSocketClient client = findTcpClient(cId);
        if (client != null) client.pause();`,
  ],
  [
    `        TcpSocketClient client = getTcpClient(cId);
        client.resume();`,
    `        TcpSocketClient client = findTcpClient(cId);
        if (client != null) client.resume();`,
  ],
  [
    `    private TcpSocketClient getTcpClient(final int id) {`,
    `    ${MARK}
    @Nullable
    private TcpSocketClient findTcpClient(final int id) {
        TcpSocket socket = socketMap.get(id);
        return socket instanceof TcpSocketClient ? (TcpSocketClient) socket : null;
    }

    private TcpSocketClient getTcpClient(final int id) {`,
  ],
];

let code = fs.readFileSync(FILE, 'utf8');
if (!code.includes(MARK)) {
  for (const [before, after] of CHANGES) {
    if (code.split(before).length !== 2) {
      throw new Error(`react-native-tcp-socket has changed, cannot patch:\n${before}`);
    }
    code = code.replace(before, () => after);
  }
  fs.writeFileSync(FILE, code);
}
