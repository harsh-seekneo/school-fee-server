import app from './src/app.js';
import env from './src/config/env.js';
import connectDb from './src/config/db.js';

async function startServer() {
  try {
    await connectDb();

    app.listen(env.port, () => {
      console.log(`${env.appName} running on port ${env.port}`);
    });
  } catch (error) {
    console.error('Server startup failed:', error);
    process.exit(1);
  }
}

startServer();