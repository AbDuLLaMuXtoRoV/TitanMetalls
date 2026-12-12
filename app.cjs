// Start file for hosts that launch the site themselves (cPanel "Setup Node.js App", Passenger).
// They load a plain script, so this one only hands over to the server.
import('./server/index.ts').catch((error) => {
  console.error(error);
  process.exit(1);
});
