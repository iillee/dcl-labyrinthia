
const mk = () => { const f = function () { return mk() }; return new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? (() => 0) : k === '__esModule' ? true : k === 'then' ? undefined : mk(), apply: () => mk(), construct: () => mk() }) }
module.exports = mk()
