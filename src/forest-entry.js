import './maps.css';
import './personal.css';
import './community.css';
import './studio.css';
import './review.css';
import './interface.jsx';
// The scene binds to controls mounted synchronously by interface.jsx.
await import('./maps.js');
await import('./focus-ui.js');
