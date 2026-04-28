import app from './src/app.js';
import env from './src/config/env.js';
import connectDb from './src/config/db.js';

const PORT = env.port || 8080;

let server;

async function startServer() {
  try {
    // ✅ Connect Database
    await connectDb();
    console.log('✅ Database connected successfully');

    // ✅ Start Server
    server = app.listen(PORT, () => {
      console.log(`🚀 ${env.appName} running on port ${PORT}`);
    });

    // ✅ Handle unhandled promise rejections
    process.on('unhandledRejection', (err) => {
      console.error('❌ Unhandled Rejection:', err);

      if (server) {
        server.close(() => process.exit(1));
      } else {
        process.exit(1);
      }
    });

    // ✅ Handle uncaught exceptions
    process.on('uncaughtException', (err) => {
      console.error('❌ Uncaught Exception:', err);
      process.exit(1);
    });

    // ✅ Graceful shutdown (Ctrl + C)
    process.on('SIGINT', () => {
      console.log('🛑 Shutting down server...');
      server.close(() => {
        console.log('✅ Server closed');
        process.exit(0);
      });
    });

  } catch (error) {
    console.error('❌ Server startup failed:', error);
    process.exit(1);
  }
}

startServer();