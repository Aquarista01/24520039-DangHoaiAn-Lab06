import { snapshot, diagnostics } from "./browserTools";
console.log(await snapshot());
console.log(await diagnostics());
