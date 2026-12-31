// Bundle the licensed Natural Earth atlas into the JS module. A static
// .json request can be blocked by a hosting proxy or a stale deployment;
// atlas initialization must not depend on a second fetch after boot.
import atlas from 'world-atlas/countries-50m.json'
export default atlas
