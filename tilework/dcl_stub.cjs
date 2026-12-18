
const Module = require('module'); const path = require('path')
const stubPath = path.join(__dirname, 'dcl_stub_target.cjs')
const orig = Module._resolveFilename
Module._resolveFilename = function (req, ...a) { if (req.startsWith('~system') || req.startsWith('@dcl/')) return stubPath; return orig.call(this, req, ...a) }
