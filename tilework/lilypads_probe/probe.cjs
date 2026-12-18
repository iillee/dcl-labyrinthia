"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key2 of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key2) && key2 !== except)
        __defProp(to, key2, { get: () => from[key2], enumerable: !(desc = __getOwnPropDesc(from, key2)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// tilework/dcl_stub_target.cjs
var require_dcl_stub_target = __commonJS({
  "tilework/dcl_stub_target.cjs"(exports2, module2) {
    "use strict";
    var mk2 = () => {
      const f = function() {
        return mk2();
      };
      return new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? (() => 0) : k === "__esModule" ? true : k === "then" ? void 0 : mk2(), apply: () => mk2(), construct: () => mk2() });
    };
    module2.exports = mk2();
  }
});

// node_modules/@protobufjs/aspromise/index.js
var require_aspromise = __commonJS({
  "node_modules/@protobufjs/aspromise/index.js"(exports2, module2) {
    "use strict";
    module2.exports = asPromise;
    function asPromise(fn, ctx) {
      var params = new Array(arguments.length - 1), offset = 0, index = 2, pending = true;
      while (index < arguments.length)
        params[offset++] = arguments[index++];
      return new Promise(function executor(resolve2, reject) {
        params[offset] = function callback(err) {
          if (pending) {
            pending = false;
            if (err)
              reject(err);
            else {
              var params2 = new Array(arguments.length - 1), offset2 = 0;
              while (offset2 < params2.length)
                params2[offset2++] = arguments[offset2];
              resolve2.apply(null, params2);
            }
          }
        };
        try {
          fn.apply(ctx || null, params);
        } catch (err) {
          if (pending) {
            pending = false;
            reject(err);
          }
        }
      });
    }
  }
});

// node_modules/@protobufjs/base64/index.js
var require_base64 = __commonJS({
  "node_modules/@protobufjs/base64/index.js"(exports2) {
    "use strict";
    var base64 = exports2;
    base64.length = function length2(string) {
      var p = string.length;
      if (!p)
        return 0;
      var n = 0;
      while (--p % 4 > 1 && string.charAt(p) === "=")
        ++n;
      return Math.ceil(string.length * 3) / 4 - n;
    };
    var b64 = new Array(64);
    var s64 = new Array(123);
    for (i = 0; i < 64; )
      s64[b64[i] = i < 26 ? i + 65 : i < 52 ? i + 71 : i < 62 ? i - 4 : i - 59 | 43] = i++;
    var i;
    base64.encode = function encode(buffer2, start2, end) {
      var parts = null, chunk = [];
      var i2 = 0, j = 0, t;
      while (start2 < end) {
        var b = buffer2[start2++];
        switch (j) {
          case 0:
            chunk[i2++] = b64[b >> 2];
            t = (b & 3) << 4;
            j = 1;
            break;
          case 1:
            chunk[i2++] = b64[t | b >> 4];
            t = (b & 15) << 2;
            j = 2;
            break;
          case 2:
            chunk[i2++] = b64[t | b >> 6];
            chunk[i2++] = b64[b & 63];
            j = 0;
            break;
        }
        if (i2 > 8191) {
          (parts || (parts = [])).push(String.fromCharCode.apply(String, chunk));
          i2 = 0;
        }
      }
      if (j) {
        chunk[i2++] = b64[t];
        chunk[i2++] = 61;
        if (j === 1)
          chunk[i2++] = 61;
      }
      if (parts) {
        if (i2)
          parts.push(String.fromCharCode.apply(String, chunk.slice(0, i2)));
        return parts.join("");
      }
      return String.fromCharCode.apply(String, chunk.slice(0, i2));
    };
    var invalidEncoding = "invalid encoding";
    base64.decode = function decode(string, buffer2, offset) {
      var start2 = offset;
      var j = 0, t;
      for (var i2 = 0; i2 < string.length; ) {
        var c = string.charCodeAt(i2++);
        if (c === 61 && j > 1)
          break;
        if ((c = s64[c]) === void 0)
          throw Error(invalidEncoding);
        switch (j) {
          case 0:
            t = c;
            j = 1;
            break;
          case 1:
            buffer2[offset++] = t << 2 | (c & 48) >> 4;
            t = c;
            j = 2;
            break;
          case 2:
            buffer2[offset++] = (t & 15) << 4 | (c & 60) >> 2;
            t = c;
            j = 3;
            break;
          case 3:
            buffer2[offset++] = (t & 3) << 6 | c;
            j = 0;
            break;
        }
      }
      if (j === 1)
        throw Error(invalidEncoding);
      return offset - start2;
    };
    base64.test = function test(string) {
      return /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(string);
    };
  }
});

// node_modules/@protobufjs/eventemitter/index.js
var require_eventemitter = __commonJS({
  "node_modules/@protobufjs/eventemitter/index.js"(exports2, module2) {
    "use strict";
    module2.exports = EventEmitter;
    function EventEmitter() {
      this._listeners = /* @__PURE__ */ Object.create(null);
    }
    EventEmitter.prototype.on = function on(evt, fn, ctx) {
      (this._listeners[evt] || (this._listeners[evt] = [])).push({
        fn,
        ctx: ctx || this
      });
      return this;
    };
    EventEmitter.prototype.off = function off(evt, fn) {
      if (evt === void 0)
        this._listeners = /* @__PURE__ */ Object.create(null);
      else {
        if (fn === void 0)
          this._listeners[evt] = [];
        else {
          var listeners = this._listeners[evt];
          if (!listeners)
            return this;
          for (var i = 0; i < listeners.length; )
            if (listeners[i].fn === fn)
              listeners.splice(i, 1);
            else
              ++i;
        }
      }
      return this;
    };
    EventEmitter.prototype.emit = function emit(evt) {
      var listeners = this._listeners[evt];
      if (listeners) {
        var args = [], i = 1;
        for (; i < arguments.length; )
          args.push(arguments[i++]);
        for (i = 0; i < listeners.length; )
          listeners[i].fn.apply(listeners[i++].ctx, args);
      }
      return this;
    };
  }
});

// node_modules/@protobufjs/float/index.js
var require_float = __commonJS({
  "node_modules/@protobufjs/float/index.js"(exports2, module2) {
    "use strict";
    module2.exports = factory(factory);
    function factory(exports3) {
      if (typeof Float32Array !== "undefined") (function() {
        var f32 = new Float32Array([-0]), f8b = new Uint8Array(f32.buffer), le = f8b[3] === 128;
        function writeFloat_f32_cpy(val, buf, pos) {
          f32[0] = val;
          buf[pos] = f8b[0];
          buf[pos + 1] = f8b[1];
          buf[pos + 2] = f8b[2];
          buf[pos + 3] = f8b[3];
        }
        function writeFloat_f32_rev(val, buf, pos) {
          f32[0] = val;
          buf[pos] = f8b[3];
          buf[pos + 1] = f8b[2];
          buf[pos + 2] = f8b[1];
          buf[pos + 3] = f8b[0];
        }
        exports3.writeFloatLE = le ? writeFloat_f32_cpy : writeFloat_f32_rev;
        exports3.writeFloatBE = le ? writeFloat_f32_rev : writeFloat_f32_cpy;
        function readFloat_f32_cpy(buf, pos) {
          f8b[0] = buf[pos];
          f8b[1] = buf[pos + 1];
          f8b[2] = buf[pos + 2];
          f8b[3] = buf[pos + 3];
          return f32[0];
        }
        function readFloat_f32_rev(buf, pos) {
          f8b[3] = buf[pos];
          f8b[2] = buf[pos + 1];
          f8b[1] = buf[pos + 2];
          f8b[0] = buf[pos + 3];
          return f32[0];
        }
        exports3.readFloatLE = le ? readFloat_f32_cpy : readFloat_f32_rev;
        exports3.readFloatBE = le ? readFloat_f32_rev : readFloat_f32_cpy;
      })();
      else (function() {
        function writeFloat_ieee754(writeUint, val, buf, pos) {
          var sign = val < 0 ? 1 : 0;
          if (sign)
            val = -val;
          if (val === 0)
            writeUint(1 / val > 0 ? (
              /* positive */
              0
            ) : (
              /* negative 0 */
              2147483648
            ), buf, pos);
          else if (isNaN(val))
            writeUint(2143289344, buf, pos);
          else if (val > 34028234663852886e22)
            writeUint((sign << 31 | 2139095040) >>> 0, buf, pos);
          else if (val < 11754943508222875e-54)
            writeUint((sign << 31 | Math.round(val / 1401298464324817e-60)) >>> 0, buf, pos);
          else {
            var exponent = Math.floor(Math.log(val) / Math.LN2), mantissa = Math.round(val * Math.pow(2, -exponent) * 8388608) & 8388607;
            writeUint((sign << 31 | exponent + 127 << 23 | mantissa) >>> 0, buf, pos);
          }
        }
        exports3.writeFloatLE = writeFloat_ieee754.bind(null, writeUintLE);
        exports3.writeFloatBE = writeFloat_ieee754.bind(null, writeUintBE);
        function readFloat_ieee754(readUint, buf, pos) {
          var uint = readUint(buf, pos), sign = (uint >> 31) * 2 + 1, exponent = uint >>> 23 & 255, mantissa = uint & 8388607;
          return exponent === 255 ? mantissa ? NaN : sign * Infinity : exponent === 0 ? sign * 1401298464324817e-60 * mantissa : sign * Math.pow(2, exponent - 150) * (mantissa + 8388608);
        }
        exports3.readFloatLE = readFloat_ieee754.bind(null, readUintLE);
        exports3.readFloatBE = readFloat_ieee754.bind(null, readUintBE);
      })();
      if (typeof Float64Array !== "undefined") (function() {
        var f64 = new Float64Array([-0]), f8b = new Uint8Array(f64.buffer), le = f8b[7] === 128;
        function writeDouble_f64_cpy(val, buf, pos) {
          f64[0] = val;
          buf[pos] = f8b[0];
          buf[pos + 1] = f8b[1];
          buf[pos + 2] = f8b[2];
          buf[pos + 3] = f8b[3];
          buf[pos + 4] = f8b[4];
          buf[pos + 5] = f8b[5];
          buf[pos + 6] = f8b[6];
          buf[pos + 7] = f8b[7];
        }
        function writeDouble_f64_rev(val, buf, pos) {
          f64[0] = val;
          buf[pos] = f8b[7];
          buf[pos + 1] = f8b[6];
          buf[pos + 2] = f8b[5];
          buf[pos + 3] = f8b[4];
          buf[pos + 4] = f8b[3];
          buf[pos + 5] = f8b[2];
          buf[pos + 6] = f8b[1];
          buf[pos + 7] = f8b[0];
        }
        exports3.writeDoubleLE = le ? writeDouble_f64_cpy : writeDouble_f64_rev;
        exports3.writeDoubleBE = le ? writeDouble_f64_rev : writeDouble_f64_cpy;
        function readDouble_f64_cpy(buf, pos) {
          f8b[0] = buf[pos];
          f8b[1] = buf[pos + 1];
          f8b[2] = buf[pos + 2];
          f8b[3] = buf[pos + 3];
          f8b[4] = buf[pos + 4];
          f8b[5] = buf[pos + 5];
          f8b[6] = buf[pos + 6];
          f8b[7] = buf[pos + 7];
          return f64[0];
        }
        function readDouble_f64_rev(buf, pos) {
          f8b[7] = buf[pos];
          f8b[6] = buf[pos + 1];
          f8b[5] = buf[pos + 2];
          f8b[4] = buf[pos + 3];
          f8b[3] = buf[pos + 4];
          f8b[2] = buf[pos + 5];
          f8b[1] = buf[pos + 6];
          f8b[0] = buf[pos + 7];
          return f64[0];
        }
        exports3.readDoubleLE = le ? readDouble_f64_cpy : readDouble_f64_rev;
        exports3.readDoubleBE = le ? readDouble_f64_rev : readDouble_f64_cpy;
      })();
      else (function() {
        function writeDouble_ieee754(writeUint, off0, off1, val, buf, pos) {
          var sign = val < 0 ? 1 : 0;
          if (sign)
            val = -val;
          if (val === 0) {
            writeUint(0, buf, pos + off0);
            writeUint(1 / val > 0 ? (
              /* positive */
              0
            ) : (
              /* negative 0 */
              2147483648
            ), buf, pos + off1);
          } else if (isNaN(val)) {
            writeUint(0, buf, pos + off0);
            writeUint(2146959360, buf, pos + off1);
          } else if (val > 17976931348623157e292) {
            writeUint(0, buf, pos + off0);
            writeUint((sign << 31 | 2146435072) >>> 0, buf, pos + off1);
          } else {
            var mantissa;
            if (val < 22250738585072014e-324) {
              mantissa = val / 5e-324;
              writeUint(mantissa >>> 0, buf, pos + off0);
              writeUint((sign << 31 | mantissa / 4294967296) >>> 0, buf, pos + off1);
            } else {
              var exponent = Math.floor(Math.log(val) / Math.LN2);
              if (exponent === 1024)
                exponent = 1023;
              mantissa = val * Math.pow(2, -exponent);
              writeUint(mantissa * 4503599627370496 >>> 0, buf, pos + off0);
              writeUint((sign << 31 | exponent + 1023 << 20 | mantissa * 1048576 & 1048575) >>> 0, buf, pos + off1);
            }
          }
        }
        exports3.writeDoubleLE = writeDouble_ieee754.bind(null, writeUintLE, 0, 4);
        exports3.writeDoubleBE = writeDouble_ieee754.bind(null, writeUintBE, 4, 0);
        function readDouble_ieee754(readUint, off0, off1, buf, pos) {
          var lo = readUint(buf, pos + off0), hi = readUint(buf, pos + off1);
          var sign = (hi >> 31) * 2 + 1, exponent = hi >>> 20 & 2047, mantissa = 4294967296 * (hi & 1048575) + lo;
          return exponent === 2047 ? mantissa ? NaN : sign * Infinity : exponent === 0 ? sign * 5e-324 * mantissa : sign * Math.pow(2, exponent - 1075) * (mantissa + 4503599627370496);
        }
        exports3.readDoubleLE = readDouble_ieee754.bind(null, readUintLE, 0, 4);
        exports3.readDoubleBE = readDouble_ieee754.bind(null, readUintBE, 4, 0);
      })();
      return exports3;
    }
    function writeUintLE(val, buf, pos) {
      buf[pos] = val & 255;
      buf[pos + 1] = val >>> 8 & 255;
      buf[pos + 2] = val >>> 16 & 255;
      buf[pos + 3] = val >>> 24;
    }
    function writeUintBE(val, buf, pos) {
      buf[pos] = val >>> 24;
      buf[pos + 1] = val >>> 16 & 255;
      buf[pos + 2] = val >>> 8 & 255;
      buf[pos + 3] = val & 255;
    }
    function readUintLE(buf, pos) {
      return (buf[pos] | buf[pos + 1] << 8 | buf[pos + 2] << 16 | buf[pos + 3] << 24) >>> 0;
    }
    function readUintBE(buf, pos) {
      return (buf[pos] << 24 | buf[pos + 1] << 16 | buf[pos + 2] << 8 | buf[pos + 3]) >>> 0;
    }
  }
});

// node_modules/@protobufjs/utf8/index.js
var require_utf8 = __commonJS({
  "node_modules/@protobufjs/utf8/index.js"(exports2) {
    "use strict";
    var utf83 = exports2;
    var replacementCharCode = 65533;
    utf83.length = function utf8_length(string) {
      var len = 0, c = 0;
      for (var i = 0; i < string.length; ++i) {
        c = string.charCodeAt(i);
        if (c < 128)
          len += 1;
        else if (c < 2048)
          len += 2;
        else if ((c & 64512) === 55296 && (string.charCodeAt(i + 1) & 64512) === 56320) {
          ++i;
          len += 4;
        } else
          len += 3;
      }
      return len;
    };
    utf83.read = function utf8_read(buffer2, start2, end) {
      if (end - start2 < 1)
        return "";
      var parts = null, chunk = [], i = 0, t, t2, c2, c3;
      while (start2 < end) {
        t = buffer2[start2++];
        if (t <= 127) {
          chunk[i++] = t;
        } else if (t >= 192 && t < 224) {
          c2 = (t & 31) << 6 | buffer2[start2++] & 63;
          chunk[i++] = c2 >= 128 ? c2 : replacementCharCode;
        } else if (t >= 224 && t < 240) {
          c3 = (t & 15) << 12 | (buffer2[start2++] & 63) << 6 | buffer2[start2++] & 63;
          chunk[i++] = c3 >= 2048 ? c3 : replacementCharCode;
        } else if (t >= 240) {
          t2 = (t & 7) << 18 | (buffer2[start2++] & 63) << 12 | (buffer2[start2++] & 63) << 6 | buffer2[start2++] & 63;
          if (t2 < 65536 || t2 > 1114111)
            chunk[i++] = replacementCharCode;
          else {
            t2 -= 65536;
            chunk[i++] = 55296 + (t2 >> 10);
            chunk[i++] = 56320 + (t2 & 1023);
          }
        }
        if (i > 8191) {
          (parts || (parts = [])).push(String.fromCharCode.apply(String, chunk.slice(0, i)));
          i = 0;
        }
      }
      if (parts) {
        if (i)
          parts.push(String.fromCharCode.apply(String, chunk.slice(0, i)));
        return parts.join("");
      }
      return String.fromCharCode.apply(String, chunk.slice(0, i));
    };
    utf83.write = function utf8_write(string, buffer2, offset) {
      var start2 = offset, c1, c2;
      for (var i = 0; i < string.length; ++i) {
        c1 = string.charCodeAt(i);
        if (c1 < 128) {
          buffer2[offset++] = c1;
        } else if (c1 < 2048) {
          buffer2[offset++] = c1 >> 6 | 192;
          buffer2[offset++] = c1 & 63 | 128;
        } else if ((c1 & 64512) === 55296 && ((c2 = string.charCodeAt(i + 1)) & 64512) === 56320) {
          c1 = 65536 + ((c1 & 1023) << 10) + (c2 & 1023);
          ++i;
          buffer2[offset++] = c1 >> 18 | 240;
          buffer2[offset++] = c1 >> 12 & 63 | 128;
          buffer2[offset++] = c1 >> 6 & 63 | 128;
          buffer2[offset++] = c1 & 63 | 128;
        } else {
          buffer2[offset++] = c1 >> 12 | 224;
          buffer2[offset++] = c1 >> 6 & 63 | 128;
          buffer2[offset++] = c1 & 63 | 128;
        }
      }
      return offset - start2;
    };
  }
});

// node_modules/@protobufjs/pool/index.js
var require_pool = __commonJS({
  "node_modules/@protobufjs/pool/index.js"(exports2, module2) {
    "use strict";
    module2.exports = pool;
    function pool(alloc, slice, size) {
      var SIZE = size || 8192;
      var MAX = SIZE >>> 1;
      var slab = null;
      var offset = SIZE;
      return function pool_alloc(size2) {
        if (size2 < 1 || size2 > MAX)
          return alloc(size2);
        if (offset + size2 > SIZE) {
          slab = alloc(SIZE);
          offset = 0;
        }
        var buf = slice.call(slab, offset, offset += size2);
        if (offset & 7)
          offset = (offset | 7) + 1;
        return buf;
      };
    }
  }
});

// node_modules/protobufjs/src/util/longbits.js
var require_longbits = __commonJS({
  "node_modules/protobufjs/src/util/longbits.js"(exports2, module2) {
    "use strict";
    module2.exports = LongBits;
    var util = require_minimal();
    function LongBits(lo, hi) {
      this.lo = lo >>> 0;
      this.hi = hi >>> 0;
    }
    var zero = LongBits.zero = new LongBits(0, 0);
    zero.toNumber = function() {
      return 0;
    };
    zero.zzEncode = zero.zzDecode = function() {
      return this;
    };
    zero.length = function() {
      return 1;
    };
    var zeroHash = LongBits.zeroHash = "\0\0\0\0\0\0\0\0";
    LongBits.fromNumber = function fromNumber2(value) {
      if (value === 0)
        return zero;
      var sign = value < 0;
      if (sign)
        value = -value;
      var lo = value >>> 0, hi = (value - lo) / 4294967296 >>> 0;
      if (sign) {
        hi = ~hi >>> 0;
        lo = ~lo >>> 0;
        if (++lo > 4294967295) {
          lo = 0;
          if (++hi > 4294967295)
            hi = 0;
        }
      }
      return new LongBits(lo, hi);
    };
    LongBits.from = function from(value) {
      if (typeof value === "number")
        return LongBits.fromNumber(value);
      if (util.isString(value)) {
        if (util.Long)
          value = util.Long.fromString(value);
        else
          return LongBits.fromNumber(parseInt(value, 10));
      }
      return value.low || value.high ? new LongBits(value.low >>> 0, value.high >>> 0) : zero;
    };
    LongBits.prototype.toNumber = function toNumber2(unsigned) {
      if (!unsigned && this.hi >>> 31) {
        var lo = ~this.lo + 1 >>> 0, hi = ~this.hi >>> 0;
        if (!lo)
          hi = hi + 1 >>> 0;
        return -(lo + hi * 4294967296);
      }
      return this.lo + this.hi * 4294967296;
    };
    LongBits.prototype.toLong = function toLong(unsigned) {
      return util.Long ? new util.Long(this.lo | 0, this.hi | 0, Boolean(unsigned)) : { low: this.lo | 0, high: this.hi | 0, unsigned: Boolean(unsigned) };
    };
    var charCodeAt = String.prototype.charCodeAt;
    LongBits.fromHash = function fromHash(hash2) {
      if (hash2 === zeroHash)
        return zero;
      return new LongBits(
        (charCodeAt.call(hash2, 0) | charCodeAt.call(hash2, 1) << 8 | charCodeAt.call(hash2, 2) << 16 | charCodeAt.call(hash2, 3) << 24) >>> 0,
        (charCodeAt.call(hash2, 4) | charCodeAt.call(hash2, 5) << 8 | charCodeAt.call(hash2, 6) << 16 | charCodeAt.call(hash2, 7) << 24) >>> 0
      );
    };
    LongBits.prototype.toHash = function toHash() {
      return String.fromCharCode(
        this.lo & 255,
        this.lo >>> 8 & 255,
        this.lo >>> 16 & 255,
        this.lo >>> 24,
        this.hi & 255,
        this.hi >>> 8 & 255,
        this.hi >>> 16 & 255,
        this.hi >>> 24
      );
    };
    LongBits.prototype.zzEncode = function zzEncode() {
      var mask = this.hi >> 31;
      this.hi = ((this.hi << 1 | this.lo >>> 31) ^ mask) >>> 0;
      this.lo = (this.lo << 1 ^ mask) >>> 0;
      return this;
    };
    LongBits.prototype.zzDecode = function zzDecode() {
      var mask = -(this.lo & 1);
      this.lo = ((this.lo >>> 1 | this.hi << 31) ^ mask) >>> 0;
      this.hi = (this.hi >>> 1 ^ mask) >>> 0;
      return this;
    };
    LongBits.prototype.length = function length2() {
      var part0 = this.lo, part1 = (this.lo >>> 28 | this.hi << 4) >>> 0, part2 = this.hi >>> 24;
      return part2 === 0 ? part1 === 0 ? part0 < 16384 ? part0 < 128 ? 1 : 2 : part0 < 2097152 ? 3 : 4 : part1 < 16384 ? part1 < 128 ? 5 : 6 : part1 < 2097152 ? 7 : 8 : part2 < 128 ? 9 : 10;
    };
  }
});

// node_modules/long/umd/index.js
var require_umd = __commonJS({
  "node_modules/long/umd/index.js"(exports2, module2) {
    (function(global2, factory) {
      function preferDefault(exports3) {
        return exports3.default || exports3;
      }
      if (typeof define === "function" && define.amd) {
        define([], function() {
          var exports3 = {};
          factory(exports3);
          return preferDefault(exports3);
        });
      } else if (typeof exports2 === "object") {
        factory(exports2);
        if (typeof module2 === "object") module2.exports = preferDefault(exports2);
      } else {
        (function() {
          var exports3 = {};
          factory(exports3);
          global2.Long = preferDefault(exports3);
        })();
      }
    })(
      typeof globalThis !== "undefined" ? globalThis : typeof self !== "undefined" ? self : exports2,
      function(_exports) {
        "use strict";
        Object.defineProperty(_exports, "__esModule", {
          value: true
        });
        _exports.default = void 0;
        var wasm2 = null;
        try {
          wasm2 = new WebAssembly.Instance(
            new WebAssembly.Module(
              new Uint8Array([
                // \0asm
                0,
                97,
                115,
                109,
                // version 1
                1,
                0,
                0,
                0,
                // section "type"
                1,
                13,
                2,
                // 0, () => i32
                96,
                0,
                1,
                127,
                // 1, (i32, i32, i32, i32) => i32
                96,
                4,
                127,
                127,
                127,
                127,
                1,
                127,
                // section "function"
                3,
                7,
                6,
                // 0, type 0
                0,
                // 1, type 1
                1,
                // 2, type 1
                1,
                // 3, type 1
                1,
                // 4, type 1
                1,
                // 5, type 1
                1,
                // section "global"
                6,
                6,
                1,
                // 0, "high", mutable i32
                127,
                1,
                65,
                0,
                11,
                // section "export"
                7,
                50,
                6,
                // 0, "mul"
                3,
                109,
                117,
                108,
                0,
                1,
                // 1, "div_s"
                5,
                100,
                105,
                118,
                95,
                115,
                0,
                2,
                // 2, "div_u"
                5,
                100,
                105,
                118,
                95,
                117,
                0,
                3,
                // 3, "rem_s"
                5,
                114,
                101,
                109,
                95,
                115,
                0,
                4,
                // 4, "rem_u"
                5,
                114,
                101,
                109,
                95,
                117,
                0,
                5,
                // 5, "get_high"
                8,
                103,
                101,
                116,
                95,
                104,
                105,
                103,
                104,
                0,
                0,
                // section "code"
                10,
                191,
                1,
                6,
                // 0, "get_high"
                4,
                0,
                35,
                0,
                11,
                // 1, "mul"
                36,
                1,
                1,
                126,
                32,
                0,
                173,
                32,
                1,
                173,
                66,
                32,
                134,
                132,
                32,
                2,
                173,
                32,
                3,
                173,
                66,
                32,
                134,
                132,
                126,
                34,
                4,
                66,
                32,
                135,
                167,
                36,
                0,
                32,
                4,
                167,
                11,
                // 2, "div_s"
                36,
                1,
                1,
                126,
                32,
                0,
                173,
                32,
                1,
                173,
                66,
                32,
                134,
                132,
                32,
                2,
                173,
                32,
                3,
                173,
                66,
                32,
                134,
                132,
                127,
                34,
                4,
                66,
                32,
                135,
                167,
                36,
                0,
                32,
                4,
                167,
                11,
                // 3, "div_u"
                36,
                1,
                1,
                126,
                32,
                0,
                173,
                32,
                1,
                173,
                66,
                32,
                134,
                132,
                32,
                2,
                173,
                32,
                3,
                173,
                66,
                32,
                134,
                132,
                128,
                34,
                4,
                66,
                32,
                135,
                167,
                36,
                0,
                32,
                4,
                167,
                11,
                // 4, "rem_s"
                36,
                1,
                1,
                126,
                32,
                0,
                173,
                32,
                1,
                173,
                66,
                32,
                134,
                132,
                32,
                2,
                173,
                32,
                3,
                173,
                66,
                32,
                134,
                132,
                129,
                34,
                4,
                66,
                32,
                135,
                167,
                36,
                0,
                32,
                4,
                167,
                11,
                // 5, "rem_u"
                36,
                1,
                1,
                126,
                32,
                0,
                173,
                32,
                1,
                173,
                66,
                32,
                134,
                132,
                32,
                2,
                173,
                32,
                3,
                173,
                66,
                32,
                134,
                132,
                130,
                34,
                4,
                66,
                32,
                135,
                167,
                36,
                0,
                32,
                4,
                167,
                11
              ])
            ),
            {}
          ).exports;
        } catch {
        }
        function Long2(low, high, unsigned) {
          this.low = low | 0;
          this.high = high | 0;
          this.unsigned = !!unsigned;
        }
        Long2.prototype.__isLong__;
        Object.defineProperty(Long2.prototype, "__isLong__", {
          value: true
        });
        function isLong2(obj) {
          return (obj && obj["__isLong__"]) === true;
        }
        function ctz322(value) {
          var c = Math.clz32(value & -value);
          return value ? 31 - c : c;
        }
        Long2.isLong = isLong2;
        var INT_CACHE2 = {};
        var UINT_CACHE2 = {};
        function fromInt2(value, unsigned) {
          var obj, cachedObj, cache;
          if (unsigned) {
            value >>>= 0;
            if (cache = 0 <= value && value < 256) {
              cachedObj = UINT_CACHE2[value];
              if (cachedObj) return cachedObj;
            }
            obj = fromBits2(value, 0, true);
            if (cache) UINT_CACHE2[value] = obj;
            return obj;
          } else {
            value |= 0;
            if (cache = -128 <= value && value < 128) {
              cachedObj = INT_CACHE2[value];
              if (cachedObj) return cachedObj;
            }
            obj = fromBits2(value, value < 0 ? -1 : 0, false);
            if (cache) INT_CACHE2[value] = obj;
            return obj;
          }
        }
        Long2.fromInt = fromInt2;
        function fromNumber2(value, unsigned) {
          if (isNaN(value)) return unsigned ? UZERO2 : ZERO2;
          if (unsigned) {
            if (value < 0) return UZERO2;
            if (value >= TWO_PWR_64_DBL2) return MAX_UNSIGNED_VALUE2;
          } else {
            if (value <= -TWO_PWR_63_DBL2) return MIN_VALUE2;
            if (value + 1 >= TWO_PWR_63_DBL2) return MAX_VALUE2;
          }
          if (value < 0) return fromNumber2(-value, unsigned).neg();
          return fromBits2(
            value % TWO_PWR_32_DBL2 | 0,
            value / TWO_PWR_32_DBL2 | 0,
            unsigned
          );
        }
        Long2.fromNumber = fromNumber2;
        function fromBits2(lowBits, highBits, unsigned) {
          return new Long2(lowBits, highBits, unsigned);
        }
        Long2.fromBits = fromBits2;
        var pow_dbl2 = Math.pow;
        function fromString2(str, unsigned, radix) {
          if (str.length === 0) throw Error("empty string");
          if (typeof unsigned === "number") {
            radix = unsigned;
            unsigned = false;
          } else {
            unsigned = !!unsigned;
          }
          if (str === "NaN" || str === "Infinity" || str === "+Infinity" || str === "-Infinity")
            return unsigned ? UZERO2 : ZERO2;
          radix = radix || 10;
          if (radix < 2 || 36 < radix) throw RangeError("radix");
          var p;
          if ((p = str.indexOf("-")) > 0) throw Error("interior hyphen");
          else if (p === 0) {
            return fromString2(str.substring(1), unsigned, radix).neg();
          }
          var radixToPower = fromNumber2(pow_dbl2(radix, 8));
          var result = ZERO2;
          for (var i = 0; i < str.length; i += 8) {
            var size = Math.min(8, str.length - i), value = parseInt(str.substring(i, i + size), radix);
            if (size < 8) {
              var power = fromNumber2(pow_dbl2(radix, size));
              result = result.mul(power).add(fromNumber2(value));
            } else {
              result = result.mul(radixToPower);
              result = result.add(fromNumber2(value));
            }
          }
          result.unsigned = unsigned;
          return result;
        }
        Long2.fromString = fromString2;
        function fromValue2(val, unsigned) {
          if (typeof val === "number") return fromNumber2(val, unsigned);
          if (typeof val === "string") return fromString2(val, unsigned);
          return fromBits2(
            val.low,
            val.high,
            typeof unsigned === "boolean" ? unsigned : val.unsigned
          );
        }
        Long2.fromValue = fromValue2;
        var TWO_PWR_16_DBL2 = 1 << 16;
        var TWO_PWR_24_DBL2 = 1 << 24;
        var TWO_PWR_32_DBL2 = TWO_PWR_16_DBL2 * TWO_PWR_16_DBL2;
        var TWO_PWR_64_DBL2 = TWO_PWR_32_DBL2 * TWO_PWR_32_DBL2;
        var TWO_PWR_63_DBL2 = TWO_PWR_64_DBL2 / 2;
        var TWO_PWR_242 = fromInt2(TWO_PWR_24_DBL2);
        var ZERO2 = fromInt2(0);
        Long2.ZERO = ZERO2;
        var UZERO2 = fromInt2(0, true);
        Long2.UZERO = UZERO2;
        var ONE2 = fromInt2(1);
        Long2.ONE = ONE2;
        var UONE2 = fromInt2(1, true);
        Long2.UONE = UONE2;
        var NEG_ONE2 = fromInt2(-1);
        Long2.NEG_ONE = NEG_ONE2;
        var MAX_VALUE2 = fromBits2(4294967295 | 0, 2147483647 | 0, false);
        Long2.MAX_VALUE = MAX_VALUE2;
        var MAX_UNSIGNED_VALUE2 = fromBits2(4294967295 | 0, 4294967295 | 0, true);
        Long2.MAX_UNSIGNED_VALUE = MAX_UNSIGNED_VALUE2;
        var MIN_VALUE2 = fromBits2(0, 2147483648 | 0, false);
        Long2.MIN_VALUE = MIN_VALUE2;
        var LongPrototype2 = Long2.prototype;
        LongPrototype2.toInt = function toInt2() {
          return this.unsigned ? this.low >>> 0 : this.low;
        };
        LongPrototype2.toNumber = function toNumber2() {
          if (this.unsigned)
            return (this.high >>> 0) * TWO_PWR_32_DBL2 + (this.low >>> 0);
          return this.high * TWO_PWR_32_DBL2 + (this.low >>> 0);
        };
        LongPrototype2.toString = function toString2(radix) {
          radix = radix || 10;
          if (radix < 2 || 36 < radix) throw RangeError("radix");
          if (this.isZero()) return "0";
          if (this.isNegative()) {
            if (this.eq(MIN_VALUE2)) {
              var radixLong = fromNumber2(radix), div = this.div(radixLong), rem1 = div.mul(radixLong).sub(this);
              return div.toString(radix) + rem1.toInt().toString(radix);
            } else return "-" + this.neg().toString(radix);
          }
          var radixToPower = fromNumber2(pow_dbl2(radix, 6), this.unsigned), rem = this;
          var result = "";
          while (true) {
            var remDiv = rem.div(radixToPower), intval = rem.sub(remDiv.mul(radixToPower)).toInt() >>> 0, digits = intval.toString(radix);
            rem = remDiv;
            if (rem.isZero()) return digits + result;
            else {
              while (digits.length < 6) digits = "0" + digits;
              result = "" + digits + result;
            }
          }
        };
        LongPrototype2.getHighBits = function getHighBits2() {
          return this.high;
        };
        LongPrototype2.getHighBitsUnsigned = function getHighBitsUnsigned2() {
          return this.high >>> 0;
        };
        LongPrototype2.getLowBits = function getLowBits2() {
          return this.low;
        };
        LongPrototype2.getLowBitsUnsigned = function getLowBitsUnsigned2() {
          return this.low >>> 0;
        };
        LongPrototype2.getNumBitsAbs = function getNumBitsAbs2() {
          if (this.isNegative())
            return this.eq(MIN_VALUE2) ? 64 : this.neg().getNumBitsAbs();
          var val = this.high != 0 ? this.high : this.low;
          for (var bit = 31; bit > 0; bit--) if ((val & 1 << bit) != 0) break;
          return this.high != 0 ? bit + 33 : bit + 1;
        };
        LongPrototype2.isSafeInteger = function isSafeInteger2() {
          var top11Bits = this.high >> 21;
          if (!top11Bits) return true;
          if (this.unsigned) return false;
          return top11Bits === -1 && !(this.low === 0 && this.high === -2097152);
        };
        LongPrototype2.isZero = function isZero2() {
          return this.high === 0 && this.low === 0;
        };
        LongPrototype2.eqz = LongPrototype2.isZero;
        LongPrototype2.isNegative = function isNegative2() {
          return !this.unsigned && this.high < 0;
        };
        LongPrototype2.isPositive = function isPositive2() {
          return this.unsigned || this.high >= 0;
        };
        LongPrototype2.isOdd = function isOdd2() {
          return (this.low & 1) === 1;
        };
        LongPrototype2.isEven = function isEven2() {
          return (this.low & 1) === 0;
        };
        LongPrototype2.equals = function equals2(other) {
          if (!isLong2(other)) other = fromValue2(other);
          if (this.unsigned !== other.unsigned && this.high >>> 31 === 1 && other.high >>> 31 === 1)
            return false;
          return this.high === other.high && this.low === other.low;
        };
        LongPrototype2.eq = LongPrototype2.equals;
        LongPrototype2.notEquals = function notEquals2(other) {
          return !this.eq(
            /* validates */
            other
          );
        };
        LongPrototype2.neq = LongPrototype2.notEquals;
        LongPrototype2.ne = LongPrototype2.notEquals;
        LongPrototype2.lessThan = function lessThan2(other) {
          return this.comp(
            /* validates */
            other
          ) < 0;
        };
        LongPrototype2.lt = LongPrototype2.lessThan;
        LongPrototype2.lessThanOrEqual = function lessThanOrEqual2(other) {
          return this.comp(
            /* validates */
            other
          ) <= 0;
        };
        LongPrototype2.lte = LongPrototype2.lessThanOrEqual;
        LongPrototype2.le = LongPrototype2.lessThanOrEqual;
        LongPrototype2.greaterThan = function greaterThan2(other) {
          return this.comp(
            /* validates */
            other
          ) > 0;
        };
        LongPrototype2.gt = LongPrototype2.greaterThan;
        LongPrototype2.greaterThanOrEqual = function greaterThanOrEqual2(other) {
          return this.comp(
            /* validates */
            other
          ) >= 0;
        };
        LongPrototype2.gte = LongPrototype2.greaterThanOrEqual;
        LongPrototype2.ge = LongPrototype2.greaterThanOrEqual;
        LongPrototype2.compare = function compare2(other) {
          if (!isLong2(other)) other = fromValue2(other);
          if (this.eq(other)) return 0;
          var thisNeg = this.isNegative(), otherNeg = other.isNegative();
          if (thisNeg && !otherNeg) return -1;
          if (!thisNeg && otherNeg) return 1;
          if (!this.unsigned) return this.sub(other).isNegative() ? -1 : 1;
          return other.high >>> 0 > this.high >>> 0 || other.high === this.high && other.low >>> 0 > this.low >>> 0 ? -1 : 1;
        };
        LongPrototype2.comp = LongPrototype2.compare;
        LongPrototype2.negate = function negate2() {
          if (!this.unsigned && this.eq(MIN_VALUE2)) return MIN_VALUE2;
          return this.not().add(ONE2);
        };
        LongPrototype2.neg = LongPrototype2.negate;
        LongPrototype2.add = function add2(addend) {
          if (!isLong2(addend)) addend = fromValue2(addend);
          var a48 = this.high >>> 16;
          var a32 = this.high & 65535;
          var a16 = this.low >>> 16;
          var a00 = this.low & 65535;
          var b48 = addend.high >>> 16;
          var b32 = addend.high & 65535;
          var b16 = addend.low >>> 16;
          var b00 = addend.low & 65535;
          var c48 = 0, c32 = 0, c16 = 0, c00 = 0;
          c00 += a00 + b00;
          c16 += c00 >>> 16;
          c00 &= 65535;
          c16 += a16 + b16;
          c32 += c16 >>> 16;
          c16 &= 65535;
          c32 += a32 + b32;
          c48 += c32 >>> 16;
          c32 &= 65535;
          c48 += a48 + b48;
          c48 &= 65535;
          return fromBits2(c16 << 16 | c00, c48 << 16 | c32, this.unsigned);
        };
        LongPrototype2.subtract = function subtract2(subtrahend) {
          if (!isLong2(subtrahend)) subtrahend = fromValue2(subtrahend);
          return this.add(subtrahend.neg());
        };
        LongPrototype2.sub = LongPrototype2.subtract;
        LongPrototype2.multiply = function multiply2(multiplier) {
          if (this.isZero()) return this;
          if (!isLong2(multiplier)) multiplier = fromValue2(multiplier);
          if (wasm2) {
            var low = wasm2["mul"](
              this.low,
              this.high,
              multiplier.low,
              multiplier.high
            );
            return fromBits2(low, wasm2["get_high"](), this.unsigned);
          }
          if (multiplier.isZero()) return this.unsigned ? UZERO2 : ZERO2;
          if (this.eq(MIN_VALUE2)) return multiplier.isOdd() ? MIN_VALUE2 : ZERO2;
          if (multiplier.eq(MIN_VALUE2)) return this.isOdd() ? MIN_VALUE2 : ZERO2;
          if (this.isNegative()) {
            if (multiplier.isNegative()) return this.neg().mul(multiplier.neg());
            else return this.neg().mul(multiplier).neg();
          } else if (multiplier.isNegative())
            return this.mul(multiplier.neg()).neg();
          if (this.lt(TWO_PWR_242) && multiplier.lt(TWO_PWR_242))
            return fromNumber2(
              this.toNumber() * multiplier.toNumber(),
              this.unsigned
            );
          var a48 = this.high >>> 16;
          var a32 = this.high & 65535;
          var a16 = this.low >>> 16;
          var a00 = this.low & 65535;
          var b48 = multiplier.high >>> 16;
          var b32 = multiplier.high & 65535;
          var b16 = multiplier.low >>> 16;
          var b00 = multiplier.low & 65535;
          var c48 = 0, c32 = 0, c16 = 0, c00 = 0;
          c00 += a00 * b00;
          c16 += c00 >>> 16;
          c00 &= 65535;
          c16 += a16 * b00;
          c32 += c16 >>> 16;
          c16 &= 65535;
          c16 += a00 * b16;
          c32 += c16 >>> 16;
          c16 &= 65535;
          c32 += a32 * b00;
          c48 += c32 >>> 16;
          c32 &= 65535;
          c32 += a16 * b16;
          c48 += c32 >>> 16;
          c32 &= 65535;
          c32 += a00 * b32;
          c48 += c32 >>> 16;
          c32 &= 65535;
          c48 += a48 * b00 + a32 * b16 + a16 * b32 + a00 * b48;
          c48 &= 65535;
          return fromBits2(c16 << 16 | c00, c48 << 16 | c32, this.unsigned);
        };
        LongPrototype2.mul = LongPrototype2.multiply;
        LongPrototype2.divide = function divide2(divisor) {
          if (!isLong2(divisor)) divisor = fromValue2(divisor);
          if (divisor.isZero()) throw Error("division by zero");
          if (wasm2) {
            if (!this.unsigned && this.high === -2147483648 && divisor.low === -1 && divisor.high === -1) {
              return this;
            }
            var low = (this.unsigned ? wasm2["div_u"] : wasm2["div_s"])(
              this.low,
              this.high,
              divisor.low,
              divisor.high
            );
            return fromBits2(low, wasm2["get_high"](), this.unsigned);
          }
          if (this.isZero()) return this.unsigned ? UZERO2 : ZERO2;
          var approx, rem, res2;
          if (!this.unsigned) {
            if (this.eq(MIN_VALUE2)) {
              if (divisor.eq(ONE2) || divisor.eq(NEG_ONE2))
                return MIN_VALUE2;
              else if (divisor.eq(MIN_VALUE2)) return ONE2;
              else {
                var halfThis = this.shr(1);
                approx = halfThis.div(divisor).shl(1);
                if (approx.eq(ZERO2)) {
                  return divisor.isNegative() ? ONE2 : NEG_ONE2;
                } else {
                  rem = this.sub(divisor.mul(approx));
                  res2 = approx.add(rem.div(divisor));
                  return res2;
                }
              }
            } else if (divisor.eq(MIN_VALUE2)) return this.unsigned ? UZERO2 : ZERO2;
            if (this.isNegative()) {
              if (divisor.isNegative()) return this.neg().div(divisor.neg());
              return this.neg().div(divisor).neg();
            } else if (divisor.isNegative()) return this.div(divisor.neg()).neg();
            res2 = ZERO2;
          } else {
            if (!divisor.unsigned) divisor = divisor.toUnsigned();
            if (divisor.gt(this)) return UZERO2;
            if (divisor.gt(this.shru(1)))
              return UONE2;
            res2 = UZERO2;
          }
          rem = this;
          while (rem.gte(divisor)) {
            approx = Math.max(1, Math.floor(rem.toNumber() / divisor.toNumber()));
            var log2 = Math.ceil(Math.log(approx) / Math.LN2), delta = log2 <= 48 ? 1 : pow_dbl2(2, log2 - 48), approxRes = fromNumber2(approx), approxRem = approxRes.mul(divisor);
            while (approxRem.isNegative() || approxRem.gt(rem)) {
              approx -= delta;
              approxRes = fromNumber2(approx, this.unsigned);
              approxRem = approxRes.mul(divisor);
            }
            if (approxRes.isZero()) approxRes = ONE2;
            res2 = res2.add(approxRes);
            rem = rem.sub(approxRem);
          }
          return res2;
        };
        LongPrototype2.div = LongPrototype2.divide;
        LongPrototype2.modulo = function modulo2(divisor) {
          if (!isLong2(divisor)) divisor = fromValue2(divisor);
          if (wasm2) {
            var low = (this.unsigned ? wasm2["rem_u"] : wasm2["rem_s"])(
              this.low,
              this.high,
              divisor.low,
              divisor.high
            );
            return fromBits2(low, wasm2["get_high"](), this.unsigned);
          }
          return this.sub(this.div(divisor).mul(divisor));
        };
        LongPrototype2.mod = LongPrototype2.modulo;
        LongPrototype2.rem = LongPrototype2.modulo;
        LongPrototype2.not = function not2() {
          return fromBits2(~this.low, ~this.high, this.unsigned);
        };
        LongPrototype2.countLeadingZeros = function countLeadingZeros2() {
          return this.high ? Math.clz32(this.high) : Math.clz32(this.low) + 32;
        };
        LongPrototype2.clz = LongPrototype2.countLeadingZeros;
        LongPrototype2.countTrailingZeros = function countTrailingZeros2() {
          return this.low ? ctz322(this.low) : ctz322(this.high) + 32;
        };
        LongPrototype2.ctz = LongPrototype2.countTrailingZeros;
        LongPrototype2.and = function and2(other) {
          if (!isLong2(other)) other = fromValue2(other);
          return fromBits2(
            this.low & other.low,
            this.high & other.high,
            this.unsigned
          );
        };
        LongPrototype2.or = function or2(other) {
          if (!isLong2(other)) other = fromValue2(other);
          return fromBits2(
            this.low | other.low,
            this.high | other.high,
            this.unsigned
          );
        };
        LongPrototype2.xor = function xor2(other) {
          if (!isLong2(other)) other = fromValue2(other);
          return fromBits2(
            this.low ^ other.low,
            this.high ^ other.high,
            this.unsigned
          );
        };
        LongPrototype2.shiftLeft = function shiftLeft2(numBits) {
          if (isLong2(numBits)) numBits = numBits.toInt();
          if ((numBits &= 63) === 0) return this;
          else if (numBits < 32)
            return fromBits2(
              this.low << numBits,
              this.high << numBits | this.low >>> 32 - numBits,
              this.unsigned
            );
          else return fromBits2(0, this.low << numBits - 32, this.unsigned);
        };
        LongPrototype2.shl = LongPrototype2.shiftLeft;
        LongPrototype2.shiftRight = function shiftRight2(numBits) {
          if (isLong2(numBits)) numBits = numBits.toInt();
          if ((numBits &= 63) === 0) return this;
          else if (numBits < 32)
            return fromBits2(
              this.low >>> numBits | this.high << 32 - numBits,
              this.high >> numBits,
              this.unsigned
            );
          else
            return fromBits2(
              this.high >> numBits - 32,
              this.high >= 0 ? 0 : -1,
              this.unsigned
            );
        };
        LongPrototype2.shr = LongPrototype2.shiftRight;
        LongPrototype2.shiftRightUnsigned = function shiftRightUnsigned2(numBits) {
          if (isLong2(numBits)) numBits = numBits.toInt();
          if ((numBits &= 63) === 0) return this;
          if (numBits < 32)
            return fromBits2(
              this.low >>> numBits | this.high << 32 - numBits,
              this.high >>> numBits,
              this.unsigned
            );
          if (numBits === 32) return fromBits2(this.high, 0, this.unsigned);
          return fromBits2(this.high >>> numBits - 32, 0, this.unsigned);
        };
        LongPrototype2.shru = LongPrototype2.shiftRightUnsigned;
        LongPrototype2.shr_u = LongPrototype2.shiftRightUnsigned;
        LongPrototype2.rotateLeft = function rotateLeft2(numBits) {
          var b;
          if (isLong2(numBits)) numBits = numBits.toInt();
          if ((numBits &= 63) === 0) return this;
          if (numBits === 32) return fromBits2(this.high, this.low, this.unsigned);
          if (numBits < 32) {
            b = 32 - numBits;
            return fromBits2(
              this.low << numBits | this.high >>> b,
              this.high << numBits | this.low >>> b,
              this.unsigned
            );
          }
          numBits -= 32;
          b = 32 - numBits;
          return fromBits2(
            this.high << numBits | this.low >>> b,
            this.low << numBits | this.high >>> b,
            this.unsigned
          );
        };
        LongPrototype2.rotl = LongPrototype2.rotateLeft;
        LongPrototype2.rotateRight = function rotateRight2(numBits) {
          var b;
          if (isLong2(numBits)) numBits = numBits.toInt();
          if ((numBits &= 63) === 0) return this;
          if (numBits === 32) return fromBits2(this.high, this.low, this.unsigned);
          if (numBits < 32) {
            b = 32 - numBits;
            return fromBits2(
              this.high << b | this.low >>> numBits,
              this.low << b | this.high >>> numBits,
              this.unsigned
            );
          }
          numBits -= 32;
          b = 32 - numBits;
          return fromBits2(
            this.low << b | this.high >>> numBits,
            this.high << b | this.low >>> numBits,
            this.unsigned
          );
        };
        LongPrototype2.rotr = LongPrototype2.rotateRight;
        LongPrototype2.toSigned = function toSigned2() {
          if (!this.unsigned) return this;
          return fromBits2(this.low, this.high, false);
        };
        LongPrototype2.toUnsigned = function toUnsigned2() {
          if (this.unsigned) return this;
          return fromBits2(this.low, this.high, true);
        };
        LongPrototype2.toBytes = function toBytes2(le) {
          return le ? this.toBytesLE() : this.toBytesBE();
        };
        LongPrototype2.toBytesLE = function toBytesLE2() {
          var hi = this.high, lo = this.low;
          return [
            lo & 255,
            lo >>> 8 & 255,
            lo >>> 16 & 255,
            lo >>> 24,
            hi & 255,
            hi >>> 8 & 255,
            hi >>> 16 & 255,
            hi >>> 24
          ];
        };
        LongPrototype2.toBytesBE = function toBytesBE2() {
          var hi = this.high, lo = this.low;
          return [
            hi >>> 24,
            hi >>> 16 & 255,
            hi >>> 8 & 255,
            hi & 255,
            lo >>> 24,
            lo >>> 16 & 255,
            lo >>> 8 & 255,
            lo & 255
          ];
        };
        Long2.fromBytes = function fromBytes2(bytes, unsigned, le) {
          return le ? Long2.fromBytesLE(bytes, unsigned) : Long2.fromBytesBE(bytes, unsigned);
        };
        Long2.fromBytesLE = function fromBytesLE2(bytes, unsigned) {
          return new Long2(
            bytes[0] | bytes[1] << 8 | bytes[2] << 16 | bytes[3] << 24,
            bytes[4] | bytes[5] << 8 | bytes[6] << 16 | bytes[7] << 24,
            unsigned
          );
        };
        Long2.fromBytesBE = function fromBytesBE2(bytes, unsigned) {
          return new Long2(
            bytes[4] << 24 | bytes[5] << 16 | bytes[6] << 8 | bytes[7],
            bytes[0] << 24 | bytes[1] << 16 | bytes[2] << 8 | bytes[3],
            unsigned
          );
        };
        if (typeof BigInt === "function") {
          Long2.fromBigInt = function fromBigInt(value, unsigned) {
            var lowBits = Number(BigInt.asIntN(32, value));
            var highBits = Number(BigInt.asIntN(32, value >> BigInt(32)));
            return fromBits2(lowBits, highBits, unsigned);
          };
          Long2.fromValue = function fromValueWithBigInt(value, unsigned) {
            if (typeof value === "bigint") return Long2.fromBigInt(value, unsigned);
            return fromValue2(value, unsigned);
          };
          LongPrototype2.toBigInt = function toBigInt() {
            var lowBigInt = BigInt(this.low >>> 0);
            var highBigInt = BigInt(this.unsigned ? this.high >>> 0 : this.high);
            return highBigInt << BigInt(32) | lowBigInt;
          };
        }
        var _default = _exports.default = Long2;
      }
    );
  }
});

// node_modules/protobufjs/src/util/minimal.js
var require_minimal = __commonJS({
  "node_modules/protobufjs/src/util/minimal.js"(exports2) {
    "use strict";
    var util = exports2;
    util.asPromise = require_aspromise();
    util.base64 = require_base64();
    util.EventEmitter = require_eventemitter();
    util.float = require_float();
    util.utf8 = require_utf8();
    util.pool = require_pool();
    util.LongBits = require_longbits();
    function isUnsafeProperty(key2) {
      return key2 === "__proto__" || key2 === "prototype" || key2 === "constructor";
    }
    util.isUnsafeProperty = isUnsafeProperty;
    util.isNode = Boolean(typeof global !== "undefined" && global && global.process && global.process.versions && global.process.versions.node);
    util.global = util.isNode && global || typeof window !== "undefined" && window || typeof self !== "undefined" && self || exports2;
    util.emptyArray = Object.freeze ? Object.freeze([]) : (
      /* istanbul ignore next */
      []
    );
    util.emptyObject = Object.freeze ? Object.freeze({}) : (
      /* istanbul ignore next */
      {}
    );
    util.isInteger = Number.isInteger || /* istanbul ignore next */
    function isInteger(value) {
      return typeof value === "number" && isFinite(value) && Math.floor(value) === value;
    };
    util.isString = function isString(value) {
      return typeof value === "string" || value instanceof String;
    };
    util.isObject = function isObject3(value) {
      return value && typeof value === "object";
    };
    util.isset = /**
     * Checks if a property on a message is considered to be present.
     * @param {Object} obj Plain object or message instance
     * @param {string} prop Property name
     * @returns {boolean} `true` if considered to be present, otherwise `false`
     */
    util.isSet = function isSet3(obj, prop) {
      var value = obj[prop];
      if (value != null && Object.hasOwnProperty.call(obj, prop))
        return typeof value !== "object" || (Array.isArray(value) ? value.length : Object.keys(value).length) > 0;
      return false;
    };
    util.Buffer = (function() {
      try {
        var Buffer2 = util.global.Buffer;
        return Buffer2.prototype.utf8Write ? Buffer2 : (
          /* istanbul ignore next */
          null
        );
      } catch (e) {
        return null;
      }
    })();
    util._Buffer_from = null;
    util._Buffer_allocUnsafe = null;
    util.newBuffer = function newBuffer(sizeOrArray) {
      return typeof sizeOrArray === "number" ? util.Buffer ? util._Buffer_allocUnsafe(sizeOrArray) : new util.Array(sizeOrArray) : util.Buffer ? util._Buffer_from(sizeOrArray) : typeof Uint8Array === "undefined" ? sizeOrArray : new Uint8Array(sizeOrArray);
    };
    util.Array = typeof Uint8Array !== "undefined" ? Uint8Array : Array;
    util.Long = /* istanbul ignore next */
    util.global.dcodeIO && /* istanbul ignore next */
    util.global.dcodeIO.Long || /* istanbul ignore next */
    util.global.Long || (function() {
      try {
        var Long2 = require_umd();
        return Long2 && Long2.isLong ? Long2 : null;
      } catch (e) {
        return null;
      }
    })();
    util.key2Re = /^true|false|0|1$/;
    util.key32Re = /^-?(?:0|[1-9][0-9]*)$/;
    util.key64Re = /^(?:[\\x00-\\xff]{8}|-?(?:0|[1-9][0-9]*))$/;
    util.longToHash = function longToHash(value) {
      return value ? util.LongBits.from(value).toHash() : util.LongBits.zeroHash;
    };
    util.longFromHash = function longFromHash(hash2, unsigned) {
      var bits = util.LongBits.fromHash(hash2);
      if (util.Long)
        return util.Long.fromBits(bits.lo, bits.hi, unsigned);
      return bits.toNumber(Boolean(unsigned));
    };
    function merge(dst) {
      var ifNotSet = typeof arguments[arguments.length - 1] === "boolean", limit = ifNotSet ? arguments.length - 1 : arguments.length;
      ifNotSet = ifNotSet && arguments[arguments.length - 1];
      for (var a = 1; a < limit; ++a) {
        var src = arguments[a];
        if (!src)
          continue;
        for (var keys = Object.keys(src), i = 0; i < keys.length; ++i)
          if (!isUnsafeProperty(keys[i]) && (dst[keys[i]] === void 0 || !ifNotSet))
            dst[keys[i]] = src[keys[i]];
      }
      return dst;
    }
    util.merge = merge;
    util.nestingLimit = 32;
    util.recursionLimit = 100;
    util.makeProp = function makeProp(obj, key2) {
      Object.defineProperty(obj, key2, {
        enumerable: true,
        configurable: true,
        writable: true
      });
    };
    util.lcFirst = function lcFirst(str) {
      return str.charAt(0).toLowerCase() + str.substring(1);
    };
    function newError(name) {
      function CustomError(message, properties) {
        if (!(this instanceof CustomError))
          return new CustomError(message, properties);
        Object.defineProperty(this, "message", { get: function() {
          return message;
        } });
        if (Error.captureStackTrace)
          Error.captureStackTrace(this, CustomError);
        else
          Object.defineProperty(this, "stack", { value: new Error().stack || "" });
        if (properties)
          merge(this, properties);
      }
      CustomError.prototype = Object.create(Error.prototype, {
        constructor: {
          value: CustomError,
          writable: true,
          enumerable: false,
          configurable: true
        },
        name: {
          get: function get() {
            return name;
          },
          set: void 0,
          enumerable: false,
          // configurable: false would accurately preserve the behavior of
          // the original, but I'm guessing that was not intentional.
          // For an actual error subclass, this property would
          // be configurable.
          configurable: true
        },
        toString: {
          value: function value() {
            return this.name + ": " + this.message;
          },
          writable: true,
          enumerable: false,
          configurable: true
        }
      });
      return CustomError;
    }
    util.newError = newError;
    util.ProtocolError = newError("ProtocolError");
    util.oneOfGetter = function getOneOf(fieldNames) {
      var fieldMap = {};
      for (var i = 0; i < fieldNames.length; ++i)
        fieldMap[fieldNames[i]] = 1;
      return function() {
        for (var keys = Object.keys(this), i2 = keys.length - 1; i2 > -1; --i2)
          if (fieldMap[keys[i2]] === 1 && this[keys[i2]] !== void 0 && this[keys[i2]] !== null)
            return keys[i2];
      };
    };
    util.oneOfSetter = function setOneOf(fieldNames) {
      return function(name) {
        for (var i = 0; i < fieldNames.length; ++i)
          if (fieldNames[i] !== name)
            delete this[fieldNames[i]];
      };
    };
    util.toJSONOptions = {
      longs: String,
      enums: String,
      bytes: String,
      json: true
    };
    util._configure = function() {
      var Buffer2 = util.Buffer;
      if (!Buffer2) {
        util._Buffer_from = util._Buffer_allocUnsafe = null;
        return;
      }
      util._Buffer_from = Buffer2.from !== Uint8Array.from && Buffer2.from || /* istanbul ignore next */
      function Buffer_from(value, encoding) {
        return new Buffer2(value, encoding);
      };
      util._Buffer_allocUnsafe = Buffer2.allocUnsafe || /* istanbul ignore next */
      function Buffer_allocUnsafe(size) {
        return new Buffer2(size);
      };
    };
  }
});

// node_modules/protobufjs/src/writer.js
var require_writer = __commonJS({
  "node_modules/protobufjs/src/writer.js"(exports2, module2) {
    "use strict";
    module2.exports = Writer;
    var util = require_minimal();
    var BufferWriter;
    var LongBits = util.LongBits;
    var base64 = util.base64;
    var utf83 = util.utf8;
    function Op(fn, len, val) {
      this.fn = fn;
      this.len = len;
      this.next = void 0;
      this.val = val;
    }
    function noop() {
    }
    function State(writer) {
      this.head = writer.head;
      this.tail = writer.tail;
      this.len = writer.len;
      this.next = writer.states;
    }
    function Writer() {
      this.len = 0;
      this.head = new Op(noop, 0, 0);
      this.tail = this.head;
      this.states = null;
    }
    var create = function create2() {
      return util.Buffer ? function create_buffer_setup() {
        return (Writer.create = function create_buffer() {
          return new BufferWriter();
        })();
      } : function create_array() {
        return new Writer();
      };
    };
    Writer.create = create();
    Writer.alloc = function alloc(size) {
      return new util.Array(size);
    };
    if (util.Array !== Array)
      Writer.alloc = util.pool(Writer.alloc, util.Array.prototype.subarray);
    Writer.prototype._push = function push(fn, len, val) {
      this.tail = this.tail.next = new Op(fn, len, val);
      this.len += len;
      return this;
    };
    function writeByte(val, buf, pos) {
      buf[pos] = val & 255;
    }
    function writeVarint32(val, buf, pos) {
      while (val > 127) {
        buf[pos++] = val & 127 | 128;
        val >>>= 7;
      }
      buf[pos] = val;
    }
    function VarintOp(len, val) {
      this.len = len;
      this.next = void 0;
      this.val = val;
    }
    VarintOp.prototype = Object.create(Op.prototype);
    VarintOp.prototype.fn = writeVarint32;
    Writer.prototype.uint32 = function write_uint32(value) {
      this.len += (this.tail = this.tail.next = new VarintOp(
        (value = value >>> 0) < 128 ? 1 : value < 16384 ? 2 : value < 2097152 ? 3 : value < 268435456 ? 4 : 5,
        value
      )).len;
      return this;
    };
    Writer.prototype.int32 = function write_int32(value) {
      return (value |= 0) < 0 ? this._push(writeVarint64, 10, LongBits.fromNumber(value)) : this.uint32(value);
    };
    Writer.prototype.sint32 = function write_sint32(value) {
      return this.uint32((value << 1 ^ value >> 31) >>> 0);
    };
    function writeVarint64(val, buf, pos) {
      var lo = val.lo, hi = val.hi;
      while (hi) {
        buf[pos++] = lo & 127 | 128;
        lo = (lo >>> 7 | hi << 25) >>> 0;
        hi >>>= 7;
      }
      while (lo > 127) {
        buf[pos++] = lo & 127 | 128;
        lo = lo >>> 7;
      }
      buf[pos++] = lo;
    }
    Writer.prototype.uint64 = function write_uint64(value) {
      var bits = LongBits.from(value);
      return this._push(writeVarint64, bits.length(), bits);
    };
    Writer.prototype.int64 = Writer.prototype.uint64;
    Writer.prototype.sint64 = function write_sint64(value) {
      var bits = LongBits.from(value).zzEncode();
      return this._push(writeVarint64, bits.length(), bits);
    };
    Writer.prototype.bool = function write_bool(value) {
      return this._push(writeByte, 1, value ? 1 : 0);
    };
    function writeFixed32(val, buf, pos) {
      buf[pos] = val & 255;
      buf[pos + 1] = val >>> 8 & 255;
      buf[pos + 2] = val >>> 16 & 255;
      buf[pos + 3] = val >>> 24;
    }
    Writer.prototype.fixed32 = function write_fixed32(value) {
      return this._push(writeFixed32, 4, value >>> 0);
    };
    Writer.prototype.sfixed32 = Writer.prototype.fixed32;
    Writer.prototype.fixed64 = function write_fixed64(value) {
      var bits = LongBits.from(value);
      return this._push(writeFixed32, 4, bits.lo)._push(writeFixed32, 4, bits.hi);
    };
    Writer.prototype.sfixed64 = Writer.prototype.fixed64;
    Writer.prototype.float = function write_float(value) {
      return this._push(util.float.writeFloatLE, 4, value);
    };
    Writer.prototype.double = function write_double(value) {
      return this._push(util.float.writeDoubleLE, 8, value);
    };
    var writeBytes = util.Array.prototype.set ? function writeBytes_set(val, buf, pos) {
      buf.set(val, pos);
    } : function writeBytes_for(val, buf, pos) {
      for (var i = 0; i < val.length; ++i)
        buf[pos + i] = val[i];
    };
    Writer.prototype.bytes = function write_bytes(value) {
      var len = value.length >>> 0;
      if (!len)
        return this._push(writeByte, 1, 0);
      if (util.isString(value)) {
        var buf = Writer.alloc(len = base64.length(value));
        base64.decode(value, buf, 0);
        value = buf;
      }
      return this.uint32(len)._push(writeBytes, len, value);
    };
    Writer.prototype.string = function write_string(value) {
      var len = utf83.length(value);
      return len ? this.uint32(len)._push(utf83.write, len, value) : this._push(writeByte, 1, 0);
    };
    Writer.prototype.fork = function fork() {
      this.states = new State(this);
      this.head = this.tail = new Op(noop, 0, 0);
      this.len = 0;
      return this;
    };
    Writer.prototype.reset = function reset() {
      if (this.states) {
        this.head = this.states.head;
        this.tail = this.states.tail;
        this.len = this.states.len;
        this.states = this.states.next;
      } else {
        this.head = this.tail = new Op(noop, 0, 0);
        this.len = 0;
      }
      return this;
    };
    Writer.prototype.ldelim = function ldelim() {
      var head = this.head, tail = this.tail, len = this.len;
      this.reset().uint32(len);
      if (len) {
        this.tail.next = head.next;
        this.tail = tail;
        this.len += len;
      }
      return this;
    };
    Writer.prototype.finish = function finish() {
      var head = this.head.next, buf = this.constructor.alloc(this.len), pos = 0;
      while (head) {
        head.fn(head.val, buf, pos);
        pos += head.len;
        head = head.next;
      }
      return buf;
    };
    Writer._configure = function(BufferWriter_) {
      BufferWriter = BufferWriter_;
      Writer.create = create();
      BufferWriter._configure();
    };
  }
});

// node_modules/protobufjs/src/writer_buffer.js
var require_writer_buffer = __commonJS({
  "node_modules/protobufjs/src/writer_buffer.js"(exports2, module2) {
    "use strict";
    module2.exports = BufferWriter;
    var Writer = require_writer();
    (BufferWriter.prototype = Object.create(Writer.prototype)).constructor = BufferWriter;
    var util = require_minimal();
    function BufferWriter() {
      Writer.call(this);
    }
    BufferWriter._configure = function() {
      BufferWriter.alloc = util._Buffer_allocUnsafe;
      BufferWriter.writeBytesBuffer = util.Buffer && util.Buffer.prototype instanceof Uint8Array && util.Buffer.prototype.set.name === "set" ? function writeBytesBuffer_set(val, buf, pos) {
        buf.set(val, pos);
      } : function writeBytesBuffer_copy(val, buf, pos) {
        if (val.copy)
          val.copy(buf, pos, 0, val.length);
        else for (var i = 0; i < val.length; )
          buf[pos++] = val[i++];
      };
    };
    BufferWriter.prototype.bytes = function write_bytes_buffer(value) {
      if (util.isString(value))
        value = util._Buffer_from(value, "base64");
      var len = value.length >>> 0;
      this.uint32(len);
      if (len)
        this._push(BufferWriter.writeBytesBuffer, len, value);
      return this;
    };
    function writeStringBuffer(val, buf, pos) {
      if (val.length < 40)
        util.utf8.write(val, buf, pos);
      else if (buf.utf8Write)
        buf.utf8Write(val, pos);
      else
        buf.write(val, pos);
    }
    BufferWriter.prototype.string = function write_string_buffer(value) {
      var len = util.Buffer.byteLength(value);
      this.uint32(len);
      if (len)
        this._push(writeStringBuffer, len, value);
      return this;
    };
    BufferWriter._configure();
  }
});

// node_modules/protobufjs/src/reader.js
var require_reader = __commonJS({
  "node_modules/protobufjs/src/reader.js"(exports2, module2) {
    "use strict";
    module2.exports = Reader;
    var util = require_minimal();
    var BufferReader;
    var LongBits = util.LongBits;
    var utf83 = util.utf8;
    function indexOutOfRange(reader, writeLength) {
      return RangeError("index out of range: " + reader.pos + " + " + (writeLength || 1) + " > " + reader.len);
    }
    function Reader(buffer2) {
      this.buf = buffer2;
      this.pos = 0;
      this.len = buffer2.length;
    }
    var create_array = typeof Uint8Array !== "undefined" ? function create_typed_array(buffer2) {
      if (buffer2 instanceof Uint8Array || Array.isArray(buffer2))
        return new Reader(buffer2);
      throw Error("illegal buffer");
    } : function create_array2(buffer2) {
      if (Array.isArray(buffer2))
        return new Reader(buffer2);
      throw Error("illegal buffer");
    };
    var create = function create2() {
      return util.Buffer ? function create_buffer_setup(buffer2) {
        return (Reader.create = function create_buffer(buffer3) {
          return util.Buffer.isBuffer(buffer3) ? new BufferReader(buffer3) : create_array(buffer3);
        })(buffer2);
      } : create_array;
    };
    Reader.create = create();
    Reader.prototype._slice = util.Array.prototype.subarray || /* istanbul ignore next */
    util.Array.prototype.slice;
    function readVarint32NearEnd(reader) {
      var value = 0;
      for (var i = 0; i < 4; ++i) {
        if (reader.pos >= reader.len)
          throw indexOutOfRange(reader);
        var b = reader.buf[reader.pos++];
        value = (value | (b & 127) << i * 7) >>> 0;
        if (b < 128)
          return value;
      }
      throw indexOutOfRange(reader);
    }
    Reader.prototype.uint32 = /* @__PURE__ */ (function read_uint32_setup() {
      var value = 4294967295;
      return function read_uint32() {
        if (this.len - this.pos < 5) {
          if (this.pos >= this.len)
            throw indexOutOfRange(this);
          if (this.buf[this.pos] >= 128)
            return readVarint32NearEnd(this);
        }
        value = (this.buf[this.pos] & 127) >>> 0;
        if (this.buf[this.pos++] < 128) return value;
        value = (value | (this.buf[this.pos] & 127) << 7) >>> 0;
        if (this.buf[this.pos++] < 128) return value;
        value = (value | (this.buf[this.pos] & 127) << 14) >>> 0;
        if (this.buf[this.pos++] < 128) return value;
        value = (value | (this.buf[this.pos] & 127) << 21) >>> 0;
        if (this.buf[this.pos++] < 128) return value;
        value = (value | (this.buf[this.pos] & 15) << 28) >>> 0;
        if (this.buf[this.pos++] < 128) return value;
        if ((this.pos += 5) > this.len) {
          this.pos = this.len;
          throw indexOutOfRange(this, 10);
        }
        return value;
      };
    })();
    Reader.prototype.int32 = function read_int32() {
      return this.uint32() | 0;
    };
    Reader.prototype.sint32 = function read_sint32() {
      var value = this.uint32();
      return value >>> 1 ^ -(value & 1) | 0;
    };
    function readLongVarint() {
      var bits = new LongBits(0, 0);
      var i = 0;
      if (this.len - this.pos > 4) {
        for (; i < 4; ++i) {
          bits.lo = (bits.lo | (this.buf[this.pos] & 127) << i * 7) >>> 0;
          if (this.buf[this.pos++] < 128)
            return bits;
        }
        bits.lo = (bits.lo | (this.buf[this.pos] & 127) << 28) >>> 0;
        bits.hi = (bits.hi | (this.buf[this.pos] & 127) >> 4) >>> 0;
        if (this.buf[this.pos++] < 128)
          return bits;
        i = 0;
      } else {
        for (; i < 3; ++i) {
          if (this.pos >= this.len)
            throw indexOutOfRange(this);
          bits.lo = (bits.lo | (this.buf[this.pos] & 127) << i * 7) >>> 0;
          if (this.buf[this.pos++] < 128)
            return bits;
        }
        bits.lo = (bits.lo | (this.buf[this.pos++] & 127) << i * 7) >>> 0;
        return bits;
      }
      if (this.len - this.pos > 4) {
        for (; i < 5; ++i) {
          bits.hi = (bits.hi | (this.buf[this.pos] & 127) << i * 7 + 3) >>> 0;
          if (this.buf[this.pos++] < 128)
            return bits;
        }
      } else {
        for (; i < 5; ++i) {
          if (this.pos >= this.len)
            throw indexOutOfRange(this);
          bits.hi = (bits.hi | (this.buf[this.pos] & 127) << i * 7 + 3) >>> 0;
          if (this.buf[this.pos++] < 128)
            return bits;
        }
      }
      throw Error("invalid varint encoding");
    }
    Reader.prototype.bool = function read_bool() {
      return this.uint32() !== 0;
    };
    function readFixed32_end(buf, end) {
      return (buf[end - 4] | buf[end - 3] << 8 | buf[end - 2] << 16 | buf[end - 1] << 24) >>> 0;
    }
    Reader.prototype.fixed32 = function read_fixed32() {
      if (this.pos + 4 > this.len)
        throw indexOutOfRange(this, 4);
      return readFixed32_end(this.buf, this.pos += 4);
    };
    Reader.prototype.sfixed32 = function read_sfixed32() {
      if (this.pos + 4 > this.len)
        throw indexOutOfRange(this, 4);
      return readFixed32_end(this.buf, this.pos += 4) | 0;
    };
    function readFixed64() {
      if (this.pos + 8 > this.len)
        throw indexOutOfRange(this, 8);
      return new LongBits(readFixed32_end(this.buf, this.pos += 4), readFixed32_end(this.buf, this.pos += 4));
    }
    Reader.prototype.float = function read_float() {
      if (this.pos + 4 > this.len)
        throw indexOutOfRange(this, 4);
      var value = util.float.readFloatLE(this.buf, this.pos);
      this.pos += 4;
      return value;
    };
    Reader.prototype.double = function read_double() {
      if (this.pos + 8 > this.len)
        throw indexOutOfRange(this, 4);
      var value = util.float.readDoubleLE(this.buf, this.pos);
      this.pos += 8;
      return value;
    };
    Reader.prototype.bytes = function read_bytes() {
      var length2 = this.uint32(), start2 = this.pos, end = this.pos + length2;
      if (end > this.len)
        throw indexOutOfRange(this, length2);
      this.pos += length2;
      if (Array.isArray(this.buf))
        return this.buf.slice(start2, end);
      if (start2 === end) {
        var nativeBuffer = util.Buffer;
        return nativeBuffer ? nativeBuffer.alloc(0) : new this.buf.constructor(0);
      }
      return this._slice.call(this.buf, start2, end);
    };
    Reader.prototype.string = function read_string() {
      var bytes = this.bytes();
      return utf83.read(bytes, 0, bytes.length);
    };
    Reader.prototype.skip = function skip(length2) {
      if (typeof length2 === "number") {
        if (this.pos + length2 > this.len)
          throw indexOutOfRange(this, length2);
        this.pos += length2;
      } else {
        do {
          if (this.pos >= this.len)
            throw indexOutOfRange(this);
        } while (this.buf[this.pos++] & 128);
      }
      return this;
    };
    Reader.recursionLimit = util.recursionLimit;
    Reader.prototype.skipType = function(wireType, depth) {
      if (depth === void 0) depth = 0;
      if (depth > Reader.recursionLimit)
        throw Error("maximum nesting depth exceeded");
      switch (wireType) {
        case 0:
          this.skip();
          break;
        case 1:
          this.skip(8);
          break;
        case 2:
          this.skip(this.uint32());
          break;
        case 3:
          while ((wireType = this.uint32() & 7) !== 4) {
            this.skipType(wireType, depth + 1);
          }
          break;
        case 5:
          this.skip(4);
          break;
        /* istanbul ignore next */
        default:
          throw Error("invalid wire type " + wireType + " at offset " + this.pos);
      }
      return this;
    };
    Reader._configure = function(BufferReader_) {
      BufferReader = BufferReader_;
      Reader.create = create();
      BufferReader._configure();
      var fn = util.Long ? "toLong" : (
        /* istanbul ignore next */
        "toNumber"
      );
      util.merge(Reader.prototype, {
        int64: function read_int64() {
          return readLongVarint.call(this)[fn](false);
        },
        uint64: function read_uint64() {
          return readLongVarint.call(this)[fn](true);
        },
        sint64: function read_sint64() {
          return readLongVarint.call(this).zzDecode()[fn](false);
        },
        fixed64: function read_fixed64() {
          return readFixed64.call(this)[fn](true);
        },
        sfixed64: function read_sfixed64() {
          return readFixed64.call(this)[fn](false);
        }
      });
    };
  }
});

// node_modules/protobufjs/src/reader_buffer.js
var require_reader_buffer = __commonJS({
  "node_modules/protobufjs/src/reader_buffer.js"(exports2, module2) {
    "use strict";
    module2.exports = BufferReader;
    var Reader = require_reader();
    (BufferReader.prototype = Object.create(Reader.prototype)).constructor = BufferReader;
    var util = require_minimal();
    function BufferReader(buffer2) {
      Reader.call(this, buffer2);
    }
    BufferReader._configure = function() {
      if (util.Buffer)
        BufferReader.prototype._slice = util.Buffer.prototype.slice;
    };
    BufferReader.prototype.string = function read_string_buffer() {
      var len = this.uint32();
      return this.buf.utf8Slice ? this.buf.utf8Slice(this.pos, this.pos = Math.min(this.pos + len, this.len)) : this.buf.toString("utf-8", this.pos, this.pos = Math.min(this.pos + len, this.len));
    };
    BufferReader._configure();
  }
});

// node_modules/protobufjs/src/rpc/service.js
var require_service = __commonJS({
  "node_modules/protobufjs/src/rpc/service.js"(exports2, module2) {
    "use strict";
    module2.exports = Service;
    var util = require_minimal();
    (Service.prototype = Object.create(util.EventEmitter.prototype)).constructor = Service;
    function Service(rpcImpl, requestDelimited, responseDelimited) {
      if (typeof rpcImpl !== "function")
        throw TypeError("rpcImpl must be a function");
      util.EventEmitter.call(this);
      this.rpcImpl = rpcImpl;
      this.requestDelimited = Boolean(requestDelimited);
      this.responseDelimited = Boolean(responseDelimited);
    }
    Service.prototype.rpcCall = function rpcCall(method, requestCtor, responseCtor, request, callback) {
      if (!request)
        throw TypeError("request must be specified");
      var self2 = this;
      if (!callback)
        return util.asPromise(rpcCall, self2, method, requestCtor, responseCtor, request);
      if (!self2.rpcImpl) {
        setTimeout(function() {
          callback(Error("already ended"));
        }, 0);
        return void 0;
      }
      try {
        return self2.rpcImpl(
          method,
          requestCtor[self2.requestDelimited ? "encodeDelimited" : "encode"](request).finish(),
          function rpcCallback(err, response) {
            if (err) {
              self2.emit("error", err, method);
              return callback(err);
            }
            if (response === null) {
              self2.end(
                /* endedByRPC */
                true
              );
              return void 0;
            }
            if (!(response instanceof responseCtor)) {
              try {
                response = responseCtor[self2.responseDelimited ? "decodeDelimited" : "decode"](response);
              } catch (err2) {
                self2.emit("error", err2, method);
                return callback(err2);
              }
            }
            self2.emit("data", response, method);
            return callback(null, response);
          }
        );
      } catch (err) {
        self2.emit("error", err, method);
        setTimeout(function() {
          callback(err);
        }, 0);
        return void 0;
      }
    };
    Service.prototype.end = function end(endedByRPC) {
      if (this.rpcImpl) {
        if (!endedByRPC)
          this.rpcImpl(null, null, null);
        this.rpcImpl = null;
        this.emit("end").off();
      }
      return this;
    };
  }
});

// node_modules/protobufjs/src/rpc.js
var require_rpc = __commonJS({
  "node_modules/protobufjs/src/rpc.js"(exports2) {
    "use strict";
    var rpc = exports2;
    rpc.Service = require_service();
  }
});

// node_modules/protobufjs/src/roots.js
var require_roots = __commonJS({
  "node_modules/protobufjs/src/roots.js"(exports2, module2) {
    "use strict";
    module2.exports = /* @__PURE__ */ Object.create(null);
  }
});

// node_modules/protobufjs/src/index-minimal.js
var require_index_minimal = __commonJS({
  "node_modules/protobufjs/src/index-minimal.js"(exports2) {
    "use strict";
    var protobuf = exports2;
    protobuf.build = "minimal";
    protobuf.Writer = require_writer();
    protobuf.BufferWriter = require_writer_buffer();
    protobuf.Reader = require_reader();
    protobuf.BufferReader = require_reader_buffer();
    protobuf.util = require_minimal();
    protobuf.rpc = require_rpc();
    protobuf.roots = require_roots();
    protobuf.configure = configure;
    function configure() {
      protobuf.util._configure();
      protobuf.Writer._configure(protobuf.BufferWriter);
      protobuf.Reader._configure(protobuf.BufferReader);
    }
    configure();
  }
});

// node_modules/protobufjs/minimal.js
var require_minimal2 = __commonJS({
  "node_modules/protobufjs/minimal.js"(exports2, module2) {
    "use strict";
    module2.exports = require_index_minimal();
  }
});

// src/config.ts
var CONFIG = {
  // ─── What gets generated ──────────────────────────────────────────
  /** First seed tried. The generator walks seed, seed+1, ... until one validates. Shared with joiners. */
  seed: 1,
  /** Daily prize puzzle (Luke, Dec 17): same daily maze for everyone from the UTC date, personal orbs / water, fastest time.
   *  enabled && !freePlay = daily mode: the level starts from the daily seed and the die / key 1 / win "Yes" restart today's
   *  daily (same seed, fresh orbs and water, respawn, timer reset) instead of rerolling. enabled false or freePlay true =
   *  the old random reroll. See src/level/daily.ts. */
  daily: {
    enabled: true,
    /** Test a specific UTC date, 'YYYY-MM-DD'. '' = today (UTC). */
    overrideDate: "",
    /** Test a specific start seed. 0 = derive it from the date. */
    overrideSeed: 0,
    /** true = keep the daily seed at start but let the die / key 1 / win "Yes" reroll random seeds as before. */
    freePlay: false,
    /** Show the live run timer / Daily panel on the HUD during play (Luke, Dec 17: hidden, keeps the cozy vibe). */
    /** The timer still runs silently; the run time, best and New best! show on the win popup. */
    showHudTimer: false
  },
  // ─── Tiles ────────────────────────────────────────────────────────
  /** 'tiles32' = Luke's 32×32 remodel (assets/models/tiles32, used at 1×). 'tiles16' = the archived Pixelwars
   *  16×16 set (assets/models/tiles16, used at 2×). Both give 32 m cells and a 10.767 m level step. */
  tileSet: "tiles32",
  /** World size of one grid cell, metres. Keep at 32 (2 parcels): parcels, insets and spawn assume it. */
  cellSize: 64,
  /** Tile body colour, applied from code (GltfNodeModifiers on the GLB 'body' node; masonry texture × this tint).
   *  Presets: 'terracotta' (default), 'pink', 'grey', 'orange', or [r, g, b] 0..1. The GLBs also carry soft pink baked in. */
  tileColor: "terracotta",
  /** Optional colour per tier (index = tier); falls back to tileColor. e.g. ['pink', 'orange', 'grey']. */
  tierColors: [],
  /** Masonry baked per tile (greyscale albedo x the colour above; massive coursed blocks at fixed world heights,
   *  voussoirs + keystone on every arch, pier quoins). Textures: assets/textures/masonry/<tile>-<mode>.png, 1024 px.
   *  'painted' = everything; 'accent' = arch rings, arch soffits and pier quoins only, plain stone elsewhere;
   *  'off' = flat tileColor + outline. */
  /*  'modeled' = no texture; tiles32_arch GLBs with modelled voussoir rings, keystones, imposts and coursed column blocks,
   *  arches dropped 3 m. Heavy: ~1.4M rendered tris per generated level (vs ~23k for 'off'; see tilework/arch-check.ts).
   *  'modeled-lite' = same arches, fewer/bigger column blocks, blocks only down to where each tile's column meets the
   *  ground (GLB depth variants -lite-d20/45/70/100): ~350k rendered tris per level. */
  /*  'plain' = simple blocks like the live tiles32 (flat tileColor + outline, no texture, no masonry), but arches lowered
   *  3 m so the band above them is taller: assets/models/tiles32_tall (live tiles32 untouched). ~same tris as 'off'. */
  masonry: "plain",
  /** glTF node the colour/texture override targets. The tile GLBs have two root nodes: 'body' and 'outline'. If tiles show the
   *  baked light grey instead of tileColor, this path did not match: try 'RootNode/body' or 'Scene/body'. */
  tileNodePath: "body",
  /** Review switch for alternate tiles: every tile of a type uses assets/models/tiles32_variants/tile32-<type>-<name>.glb,
   *  e.g. { straight: 'gate' }. Transitions are never swapped. {} = base tiles. The seeded dressing pass will replace this. */
  tileVariants: {},
  /** Seeded dressing pass (src/level/dress.ts): swaps a share of base tiles for cosmetic variants
   *  (assets/models/tiles32_variants/tile32-<type>-<variant>.glb). Same mix every seed; the seed only moves where they land.
   *  tileVariants above, when set for a type, overrides this for that type. */
  dress: {
    enabled: false,
    // off until every catalogue GLB exists in assets/models/tiles32_variants (a missing one = a hole in the walkway)
    /** Share of swappable tiles (eligible tiles whose type has a catalogue entry) that get a variant. The pass aims for `aim`
     *  every seed and never leaves [min, max] unless the layout physically cannot fit min under the spacing rules. */
    targetShare: { min: 0.25, aim: 0.33, max: 0.4 },
    /** Variants available per base type. Only these types are ever swapped. */
    catalogue: {
      straight: [],
      // gate archived (tilework/variants_plan/archive)
      turn: [],
      // tower archived
      fork: [],
      // kiosk archived; planned: 'broken'
      cross: [],
      // planned: 'plaza'
      ramp: []
      // planned: 'broken' (smooth ramp surface kept)
    },
    /** Per variant, keyed '<type>:<variant>'. weight = share of the swaps relative to how many tiles of that type exist
     *  (quota_v ∝ weight × tiles of its type). spacing = min distance in cells to the same variant on the same tier
     *  (shifted-lattice tiles sit half a cell off, so 2 also blocks diagonal neighbours). Missing entry = weight 1, spacing 2. */
    variants: {
      "straight:gate": { weight: 1, spacing: 2 },
      "turn:tower": { weight: 1, spacing: 2 },
      "fork:kiosk": { weight: 1, spacing: 2 }
      // 'cross:plaza': { weight: 1, spacing: 2 },
      // 'ramp:broken': { weight: 1, spacing: 2 },
      // 'fork:broken': { weight: 1, spacing: 2 },
    },
    /** No two swapped tiles joined directly by a walkway (any variants). */
    noAdjacent: true,
    /** Tiles within this many cells (planar, ≤ one level up/down) of the spawn tile stay base. 1 = spawn + its direct neighbours. */
    spawnClear: 1,
    /** Districts: seeded centres spread over (x, z, tier); tiles near a centre are preferred, so variants cluster.
     *  count = max(minCount, round(swappable / perTiles)). Score = weight × theme × falloff(distance / radius) + jitter × rand.
     *  falloff = exp(-(d/radius)²), floored at `outside` so every tile can still be picked when districts fill up. */
    districts: {
      perTiles: 18,
      minCount: 2,
      radius: 1.6,
      outside: 0.15,
      jitter: 0.25,
      /** One tier counts as this many cells of distance when measuring to a district centre. */
      tierScale: 1.5,
      /** District themes: multiplier per '<type>:<variant>' (missing = 1). Each district draws one theme by weight. */
      themes: {
        mixed: { weight: 1, mult: {} }
      }
    }
  },
  /** Pink-box void finder (src/level/voids.ts, drawn by src/level/voidMarkers.ts): deck-level holes, i.e. the open square
   *  between neighbouring tiles' arms around a lattice corner (the inner side of an L of walkways), framed by walkways on 3+ sides.
   *  Review aid: translucent pink, no collider. Headless check: scripts/voids-test.ts. */
  voids: {
    enabled: true,
    /** Soft target per seed. Up to targetCount holes need minQuality; extra ones (up to maxCount) need bonusQuality. */
    targetCount: 2,
    maxCount: 4,
    /** Quality is 0..1 (weighted mean of the parts below). */
    minQuality: 0.6,
    bonusQuality: 0.72,
    /** Framed sides needed. Each side of the hole is two half-arms (one from each tile along it); one half counts 0.5. */
    minSides: 3,
    /** Max spread of the framing deck tops, metres (ramps contribute their whole slope along the half-arm). 11 ≈ one level. */
    heightTol: 11,
    /** Box top this far under the lowest framing deck top, and box depth, metres. */
    topInset: 0.5,
    depth: 4,
    /** Clearance kept from every tile solid (piers, decks, arches, ramps, transitions): sideways (also the inset from the deck edges),
     *  below a solid, above a solid. */
    margin: 3,
    marginBelow: 6,
    marginAbove: 2,
    /** Walkway headroom kept clear over every deck, plus its own margin. */
    headroom: 7,
    airMargin: 1,
    /** Box bottom at least this far above the water. */
    waterClear: 3,
    /** When the full hole is blocked (another lattice's walkway or a transition tail crossing it), sides are trimmed in trimStep
     *  steps up to maxTrim each; the box must stay at least minSize metres across. */
    trimStep: 4,
    maxTrim: 12,
    minSize: 16,
    /** Visibility: deck viewpoints (tile centres and arm midpoints, eye 1.7 m) within visRange; visTarget clear views = full marks.
     *  openBelow (share of the footprint with nothing under it down to the water) is a quarter of the visibility part. */
    visRange: 128,
    visTarget: 10,
    /** Distance from the spawn deck (tier-0 tile at cell 0,0): closer than spawnMin is rejected; full marks up to spawnPrefer,
     *  falling to 0 over spawnFalloff more metres. */
    spawnMin: 32,
    spawnPrefer: 128,
    spawnFalloff: 256,
    /** Min plan distance between two chosen hole centres. */
    minSpacing: 96,
    weights: { enclosure: 0.45, visibility: 0.3, size: 0.1, spawn: 0.15 },
    /** Seeded tie-break noise added to quality (± jitter / 2). */
    jitter: 0.02,
    // ─── One pink zone per level (src/level/levelVoids.ts) ───
    /** true = one void per pink-zone level (levelBands); false = the plain greedy pick above (targetCount / maxCount). */
    perLevel: true,
    /** Pink-zone levels, counted from the top. */
    levelCount: 3,
    /** Each pink-zone level = a band of deck levels, as [from, to] offsets below the highest deck level of the city
     *  (0 = top). Default: top level L(top)…L(top-1), then L(top-2)…L(top-3), then L(top-4)…L(top-5). */
    levelBands: [[0, 1], [2, 3], [4, 5]],
    /** If a band has no candidate, minSides is lowered through these steps (logged). */
    relaxSides: [2.5, 2],
    /** Draw the pink boxes (src/level/voidMarkers.ts): translucent, no collider, a floating "level n" label. */
    markers: true,
    markerAlpha: 0.35,
    /** Box tint per pink-zone level (0 = top). */
    markerColors: [[1, 0.25, 0.7], [1, 0.45, 0.8], [0.8, 0.35, 1]],
    /** Pink-zone tile (Luke's tiles_03.skp group "Difference", exported to assets/models/pinkzone/pinkzone-tile.glb).
     *  true = each pink zone gets this tile instead of the translucent pink box: centred on the box, its flat top flush with
     *  the deck top of the zone's level, at its modelled size (squared in repair to 22 x 22 native = 44 x 44 m; was 22 x 21.7 = 44 x 43.4 m). The "Layer n" label stays.
     *  false = the old pink boxes (there is no generated monument code in the project to switch back to). */
    useTile: true,
    pinkTileSrc: "assets/models/pinkzone/pinkzone-tile.glb",
    /** Extra scale on the pink-zone tile (1 = modelled size, same 2x as the tiles32 tiles). */
    pinkTileScale: 1,
    /** Quarter turns (clockwise from above) applied to every pink-zone tile. */
    pinkTileRotation: 0,
    /** true = the tile's invisible collider is solid (walkable top); false = no collider, like the old boxes. */
    pinkTileCollider: true
  },
  /** Pink-zone tile variants (Luke, Dec 17).
   *  magentaBowl true = use pinkzone-tile-magenta.glb, a copy of the pink-zone tile whose bowl (the hollow inside its rim)
   *  is the orb's neon magenta #FF0090, matte; everything else is identical. false = the original pinkzone-tile.glb. */
  pinkzone: {
    magentaBowl: true,
    magentaTileSrc: "assets/models/pinkzone/pinkzone-tile-magenta.glb",
    /** true = only ONE pink zone gets the pink-zone tile: the Layer 1 one (level 0), or if that layer has none, the highest
     *  pink zone available. Every other pink zone gets pinkzone-tile-flat.glb instead: the same tile with the bowl lifted flat,
     *  so it is the plain orange deck, flush and walkable, with no bowl (Luke, Dec 17). false = every pink zone gets the tile. */
    onlyFirst: true,
    flatTileSrc: "assets/models/pinkzone/pinkzone-tile-flat.glb",
    /** Layer 2 yellow bowl (Luke, Dec 17): copy of pinkzone-tile-magenta.glb with the bowl in matte yellow #FFE000. */
    yellowTileSrc: "assets/models/pinkzone/pinkzone-tile-yellow.glb",
    /** Pink-zone generation (Luke, Dec 17): a hole only qualifies as a pink zone if at least this many of the four tiles
     *  around it are flat tiles (ramps never count: they slope along the hole's side) whose deck top is exactly at the
     *  pink-zone top and that reach the hole with an arm. 0 = off. Applies to every candidate, also when levelVoids.ts
     *  relaxes minSides or falls back to the nearest candidate, so a layer with no qualifying hole gets no pink zone. */
    minSameLevelNeighbors: 3
  },
  /** Play grid is gridSize × gridSize cells, 32 m (2 parcels) each. Tested with the Pixelwars generator: 5, 6, 7 work as-is;
   *  8 works only with gen.requireTeleporterPair / requireFairness = false (and is slow: seconds per seed);
   *  4 and 9+ find no valid level (the verticality / base-apron gates in generator.ts are tuned for 5..8). */
  gridSize: 5,
  /** true = every layout is a 180° image of itself. false = asymmetric, held to a fairness check instead. */
  symmetric: false,
  // ─── Scene footprint ──────────────────────────────────────────────
  /** Scene is parcels × parcels (16 m each). Must be ≥ 2 × gridSize. Extra parcels are empty margin. */
  parcels: 100,
  /** World Y of the middle level (L0). L-1 is one STEP (10.77 m) lower, L+1 one STEP higher. */
  altitude: 30,
  /** Lowers the whole level assembly (tiles, colliders, ramps, spawn, hold floor, fall rescue, overview focus) by this many metres.
   *  Measured before: lowest walkable deck top (collider top, tile origin + 0.5) at y 8.97, water at 1.58, i.e. 7.39 m above the water.
   *  5.886 puts it at y 3.08, 1.5 m above the water. levels.maxHeight is lowered by the same amount so the generated stack is unchanged. */
  levelYOffset: 5.886,
  // ─── Generator tuning (same defaults Pixelwars shipped with) ──────
  gen: {
    /** Net attempts per seed before the frozen fallback (or the next seed). */
    netAttempts: 1500,
    /** Valid candidates scored per seed; the best-scoring one is kept. */
    netCandidates: 6,
    /** Max share of flat-flat links removed when thinning (0 = dense woven net, 0.25 = default). */
    thinMax: 0.25,
    /** Min share of non-base cells that must hold a tile. */
    minCoverage: 0.7,
    /** Cells around each base kept flat at L0. */
    apron: 1,
    /** Asymmetric verticality gates (ignored when symmetric = true). */
    vertMinShare: 0.45,
    vertMinEach: 3,
    vertMinRamps: 4,
    /** Pixelwars game rules. Turn off to test pure level shape with no teleporter / RED-BLUE fairness gate. */
    requireTeleporterPair: true,
    requireFairness: true,
    /** Seeds tried (seed .. seed+maxSeedAttempts-1) before giving up. */
    maxSeedAttempts: 500
  },
  // ─── Abilities + overview (ported from Pixelwars; see src/client/*) ───────────
  abilities: {
    /** Dash (Pixelwars "Lunge"): E key / on-screen slot. A short horizontal impulse along the facing, then a brake. */
    dash: {
      enabled: true,
      cooldownS: 2,
      activeS: 0.2,
      recoveryS: 0.2,
      /** Horizontal impulse (avatar scale, not tile scale). Pixelwars: 56. */
      impulse: 56,
      brake: 0.7,
      /** Downward force held while a grounded dash is active so it follows ramps instead of launching off them. */
      stickForce: 120,
      /** Dash sound volume (0..1). Was 0.9. */
      soundVolume: 0.45,
      /** Plays the avatar 'punch' emote (upper body) on press, as in Pixelwars. */
      emote: true
    },
    /** Roll: F key (InputAction.IA_SECONDARY) / on-screen slot. A quick forward ground roll along the avatar's facing: a full-body
     *  scene emote that carries travelM of forward root motion, then the player is moved that far as the clip ends (a full-body emote
     *  disables the explorer's character controller, so impulses cannot move the player while it plays).
     *  Its sound is Flagtag's swoosh. */
    roll: {
      enabled: false,
      // roll abandoned (Dec 14 2026): false = no F handling, no roll button, no roll sound, no roll code loaded
      /** Total cooldown from the press (includes activeS). */
      cooldownS: 1.2,
      /** Length of the emote clip (15 frames at 30 fps = 0.5 s); walk / run / jump input is locked while the roll runs. */
      activeS: 0.5,
      /** Forward root motion baked into the clip (TRAVEL in scripts/emotes/make_roll_emote.py). The player is moved this far when the clip ends
       *  (less if a wall is closer; the landing height comes from a downward ray). Keep the two equal. */
      travelM: 0.8,
      /** Fallback only (the emote failed to play): the old dash-style horizontal impulse. */
      impulse: 28,
      /** Fallback only: downward force held while the impulse roll is active so it follows ramps instead of launching off them. */
      stickForce: 120,
      /** Roll sound volume (0..1). */
      soundVolume: 0.35,
      /** Full-body avatar emote played on each roll (triggerSceneEmote, loop false; the file name must end in _emote.glb). Built with the
       *  Decentraland Blender toolkit by scripts/emotes/make_roll_emote.py + fix_emote_glb_v4.py: a 15-frame (0.5 s) low ground forward
       *  roll with 0.8 m of forward root motion. */
      animation: "assets/animations/roll3_emote.glb",
      /** Comparison test: set to 'assets/animations/refbackflip_emote.glb' and F just plays that marketplace backflip (local testing only,
       *  gitignored, do not deploy) with none of the roll logic. '' = off (normal roll). */
      testAnimation: ""
    },
    /** Burst UI only. Its effect in Pixelwars is a team paint shockwave + knockback, which Labyrinthia has no systems for,
     *  so the slot is shown dimmed and does nothing (and is hidden entirely while enabled is false, so the Roll slot sits next to Dash). No key is bound to it. */
    burst: { enabled: false, cooldownS: 8 },
    /** Overview (top-down) camera. Key 4 toggles; while open 1 / 2 zoom, 3 rotates 90°. Scales are "metres of view" at 60° fov
     *  Zoom steps copied from Cryocene topDownCamera.ts (Dec 17 2026): desktop 7/29/60/84/118, opens at 29; mobile 5/11.67/18.33/25, opens closest. */
    overview: { desktopScales: [7, 29, 60, 84, 118], desktopDefault: 29, mobileScales: [5, 11.67, 18.33, 25] }
  },
  // ─── Water (ported from Flagtag; src/client/water.ts) ─────────────────────────
  water: {
    /** false = no water, splashes, sound or tint at all. */
    enabled: true,
    /** Mean surface height (world Y). Piers are carried down to y = 0, so 1.58 (Flagtag's depth over its floor) leaves the bottom
     *  1.6 m of every pier in the water and everything from the lowest deck (y 30) up well clear of it. */
    y: 1.58,
    /** true = after each level build (and every seed change) the water is raised to sit under the deck set by underDeck below
     *  the top, with the same gap it has now under the lowest deck top (src/level/waterLevel.ts). false = always the fixed y above. */
    followLayer3: true,
    /** Deck the water sits under, counted down in deck levels from the top deck: water y = that deck's top surface - the gap
     *  the old water (y 1.58) had under the lowest deck top (1.5 m). 3 = bottom deck of Layer 2 (Layer 2 = levelBands[1] [2, 3]);
     *  4 = top deck of Layer 3. Only used when followLayer3 is true. */
    underDeck: 2,
    /** Extra metres the water is lowered on top of the height above (src/level/waterLevel.ts), so it no longer shows inside the
     *  round hollow in the top of the pink-zone tile. The hollow bottom is 1.6 native = 3.2 m under the tile top (a closed bowl,
     *  not a hole); 2.2 puts the water 3.7 m under the deck top, 0.5 m below the hollow bottom. 0 = old height. */
    extraDrop: 0.6,
    /** 'square' = water covers the parcel bounds edge to edge (inset 0.5 m). 'circle' = the Pixelwars / Flagtag disk inscribed in the scene. */
    shape: "square",
    /** Side of the square / diameter of the circle in metres. 0 = fit the scene (parcels × 16 = 768 m, minus 0.5 m inset baked in).
     *  Smaller values shrink the baked mesh (texture stretches). */
    size: 0,
    /** Height multiplier for the 0.10 m ripples (0 = flat). */
    waveScale: 1,
    /** false = a flat plane with the scrolling normal only (no morph clip). */
    waves: true,
    /** Billboard splashes while moving through the surface (local player only, as in Flagtag). */
    splashes: true,
    /** Looped wade sound while moving through the surface. */
    sound: true,
    volume: 0.5,
    /** Blue full-screen tint while the head is under the surface. */
    underwaterTint: true,
    /** Walkable sea bed at floorY (invisible to the pier extension boxes, which end at 0). OFF by default: with no floor the
     *  water never blocks anything and the normal fall rescue (fallRescue / respawnDrop) still pulls you back.
     *  ON: you land in the shallows and can wade, and wadeRescueS seconds standing in it puts you back on the last deck. */
    floorCollider: false,
    floorY: 0,
    wadeRescueS: 8,
    /** Pixelwars ocean ambience (assets/sounds/ocean.mp3): always playing, global, looping. Separate from the wade sound above. */
    ambience: true,
    /** Pixelwars OCEAN_AMBIENCE_VOLUME. */
    ambienceVolume: 0.2,
    /** true = Pixelwars' sea, static (no waves): its swell meshes at their flat base pose, the flat rim fading to the horizon
     *  colour, and its two haze rings (fog) just inside the parcel edge. Built for 80 x 80 parcels (1280 m); scaled to the scene.
     *  false = the old Labyrinthia water (shape / waves above). */
    pixelwarsSea: true,
    /** Pixelwars sea motion: 'calm' (default) = flat, still water; 'waves' = Pixelwars' looping swell clip.
     *  Calm keeps the clip but gives it weight 0, because the clip's first frame is already wavy. */
    seaMotion: "calm",
    /** Core loop (Luke, Dec 17): the magenta orb resting in the magenta bowl drains the water by this many deck levels
     *  (1 level = STEP, 21.53 m; 3 = 64.6 m). Removing the orb (pickup) brings it back up. src/client/water.ts. */
    drainLevels: 3,
    /** Seconds for a full drain (ease in-out). A reversal mid-way scales with the distance left. */
    drainS: 9,
    /** Seconds for a full refill back to the normal height (ease in-out). */
    refillS: 9
  },
  // ─── Lilypads (Flagtag LilyPad_01; src/client/lilypads.ts) ───────────────────
  lilypads: {
    enabled: true,
    /** Target number of pads on square water (fewer if the spacing cannot fit them). Circular water scales this by area. */
    count: 150,
    /** Pad diameter range in metres (a pad is about 0.82 m across at scale 1). */
    diameterMin: 2,
    diameterMax: 4,
    /** Minimum gap (m) between the edges of two pads, so pads never touch or clump. */
    minGap: 3,
    /** Gap (m) kept between a pad and the tile geometry at the water level. */
    pierGap: 1,
    /** 0 = scatter from the level seed (changes with each new level). Any other value = fixed scatter. */
    seed: 0,
    /** Gentle up/down bob as in Flagtag (±0.06 m), per pad. */
    bob: true,
    /** Walkable colliders on the pads (the model's invisible LilyPad_01_collider node, physics + pointer, as in Flagtag). */
    colliders: true
  },
  /** true = show the old always-visible debug panel top-left. false = its text lives inside the gear dropdown instead. */
  debugPanel: false,
  // ─── Client behaviour ─────────────────────────────────────────────
  /** Tiles grow in one by one (Pixelwars reveal cascade). false = appear at full size immediately. */
  reveal: false,
  /** Fall below the lowest level by this many metres → teleport back to spawn. */
  respawnDrop: 50,
  /** Per-frame time budget (ms) for background generation. */
  genBudgetMs: 6,
  // ─── Stacked tiers (src/level/shift.ts) ───────────────────────────
  levels: {
    /** Tiers in the stack: tier 0 = main generator, then shifted / main / shifted … each one level higher.
     *  1 = main grid only. Top deck ≈ altitude + count × 10.8 m. */
    count: 6,
    /** Empty main cells added around the tier-0 grid (room for upper main tiers). parcels must be ≥ 2 × (gridSize + 2 × ring). */
    ring: 3,
    /** Closed loops per upper tier (each joined by its own transitions). */
    loopsPerTier: 2,
    /** Crossings under / over other walkways required for tiers ≥ 2 (tier 1 uses shift.minUnder). */
    minUnder: 1,
    /** First loop of a tier must reach that tier's top level. */
    requireTop: true,
    /** Whole-stack retries with fresh random streams when a tier does not fit (keeps the tallest). */
    restarts: 3,
    /** Levels in each tier's window minus one (3 → a tier spans 4 levels, so ramp runs can climb 3 in a row). */
    span: 3,
    /** Each tier's window starts minRise..maxRise levels above the previous one (2 = skip a level). */
    minRise: 1,
    maxRise: 2,
    /** Highest deck allowed, metres (Decentraland: sync issues above 200 m, hard cap 330 m). */
    maxHeight: 190
  },
  // ─── Dense peak prototype (src/level/shift.ts, src/level/peak.ts) ───
  peak: {
    /** true = the top tiers stay inside a shrinking footprint around one centre (radius cap). false = old generation, unchanged. */
    enabled: false,
    /** true = ALSO use the old seed-retry path (src/level/peak.ts: skip seeds whose Layer 1 is not one piece). Keep false. */
    retry: false,
    /** First tier held inside the footprint (tier 0 = base network; tiers 0..5). 3 = the last three tiers. */
    fromTier: 3,
    /** Footprint radius in cells (64 m) for tier fromTier, fromTier+1, ... (last value repeats). */
    radiusCells: [4.5, 4, 3.5],
    /** Transition tiles may sit this many cells outside the footprint (they join the loop to the tier below). */
    transitionSlack: 0.75,
    /** If no loop fits inside the cap, retry that tier with the radius multiplied by this (1 = skip), then unconstrained. */
    relaxFactor: 1.5,
    /** Validate: Layer 1 (top band, CONFIG.voids.levelBands[0]) must be one connected piece. */
    requireConnected: true,
    /** Validate: at least this many flat tiles on the top deck. */
    minTopFlat: 3,
    /** Seeds tried (start seed, +1, ...) for the peak check before giving up and keeping the best one. */
    maxSeedTries: 40
  },
  // ─── Peak-first Layer 1 (src/level/shift.ts planPeak / connectPeak) ───
  /** Luke, Dec 17: a small Layer 1 ABOVE the stack; today's structure becomes Layer 2. Placed in the two cell rows just outside
   *  the tier bounds on one (seeded) side, so Layer 2 is generated exactly as before and shares no pier column with it;
   *  then joined down to Layer 2 (L5-L7) by a shortest walkway of new tiles.
   *  Two 2×2 rings of flat tiles, L8 (deck top 175.35 m) and L9 (196.89 m), joined by a ramp, plus a ramp down to an L7
   *  landing. Each ring frames a 4-sided pink-zone hole. levels.maxHeight stays 190 so Layer 2 itself is generated as before.
   *  false = today's level, unchanged. */
  peakFirst: {
    enabled: true,
    /** Water sits under this deck, counted down from the top deck (1 = under L8: 173.25 m; drainLevels 3 → 108.65 m).
     *  CONFIG.water.underDeck applies when this is off or a seed got no Layer 1. */
    waterUnderDeck: 1,
    /** Lowest deck level the walkway down to Layer 2 may use (L5 deck top 110.75 m, dry after the drain). */
    minConnectLevel: 5,
    /** Max new tiles in that walkway. */
    maxConnect: 14,
    /** Layer 1 placements tried (new side / offset each) until one can be joined to Layer 2. */
    tries: 16
  },
  // ─── Peak stamp (src/level/peakStamp.ts): post-generation compact peak ───
  peakStamp: {
    /** true = after normal generation, stamp one compact peak and join Layer 1 into one piece. false = unchanged generation. */
    enabled: false,
    /** Core = Layer 1 tile with most Layer 1 tiles within this many cells. */
    coreRadius: 2.5,
    /** Summit search radius around the core, cells. */
    searchRadius: 3,
    /** Max shoulder-height tiles filled in around the summit / core. */
    fillMax: 6
  },
  /** Falling more than this below the last deck you stood on puts you back on that deck (nearest tile centre). */
  fallRescue: 50,
  // ─── Drowning meter while swimming (src/client/drown.ts), ported from Flagtag waterSystem.ts ───
  drown: {
    enabled: true,
    /** Seconds of air while swimming (Flagtag DROWN_TIME 5). */
    airS: 5,
    /** Seconds out of the water before air starts refilling (Flagtag RECHARGE_DELAY 5). */
    rechargeDelayS: 5,
    /** Seconds to refill from empty to full once refilling starts (Flagtag RECHARGE_TIME 5). */
    rechargeS: 5,
    /** Death sequence length: fade to black, teleport to spawn, fade back (Flagtag uses 10 s with a countdown). */
    deathS: 3,
    fadeInS: 1.5,
    fadeOutS: 0.8,
    /** Seconds after respawn before air can drain again (Flagtag 2). */
    cooldownS: 2
  },
  // ─── Swim emote (src/client/swim.ts) ───
  swimEmote: {
    /** true = play the breaststroke loop while swimming; stopped when leaving the water. false = no swim emote. */
    enabled: true,
    /** Breaststroke loop, 38 frames at 30 fps (1.27 s), in place, starts and ends on the glide pose. Built with the
     *  Decentraland Blender toolkit by scripts/emotes/make_swim_emote.py. The file name must end in _emote.glb. */
    src: "assets/animations/swim_emote.glb",
    /** true = upper body only (AvatarMask.AM_UPPER_BODY), so it keeps playing while you swim: a full-body emote is cut as soon
     *  as the player moves. false = full body, which only shows while standing still in the water. */
    upperBodyOnly: true,
    /** Full-body tread-water loop played while standing still in the water (1.8 s, seamless). Moving switches back to the
     *  upper-body breaststroke. Built by scripts/emotes/make_swim_idle_emote.py. '' = no idle emote. */
    idleSrc: "assets/animations/swim_idle_emote.glb",
    /** Horizontal speed (m/s) below which the swimmer counts as standing still (idle tread), after a 0.25 s debounce. */
    idleSpeedThreshold: 0.3,
    /** Bob while swimming: the invisible swim floor rises and falls between its base height and +2 x this (m).
     *  0.05 gives a 0.10 m bob. 0 = no bob. */
    bobAmplitude: 0.05,
    /** Seconds per bob cycle (matches the ~1.3 s breaststroke loop). */
    bobPeriodS: 1.3
  },
  // ─── Loop search + transitions (src/level/shift.ts) ───────────────
  shift: {
    /** Add the half-cell shifted lattice (a closed loop) joined to the main grid by transition tiles. */
    enabled: true,
    /** Loop length in shifted cells (min / max). */
    minLoop: 6,
    maxLoop: 18,
    /** Ramps the loop must contain, and loop edges that pass under / over a main walkway. */
    minRamps: 2,
    minUnder: 2,
    rampsInARow: true,
    /** 0..1: how often the search tries level changes first. */
    rampBias: 0.5,
    /** Transition tiles per level (it keeps trying other loops until minTransitions fit). */
    minTransitions: 1,
    maxTransitions: 3,
    /** Loop searches per level, and total DFS steps across them (bounds the one-frame cost). */
    loopAttempts: 200,
    searchBudget: 15e4,
    /** DFS steps per single loop attempt. */
    attemptBudget: 3e3
  },
  // --- The key (src/level/keyOrb.ts) ---
  /** First step: one blue glowing orb on a random flat tile above the water line. Spot is seeded from the level seed (same for all players). No pickup yet. */
  key: {
    enabled: true,
    /** Sphere diameter, metres. 0.6 since the pickup (was 1): the two-hand overhead hold and the pickup clip are built for a
     *  0.6 m ball (a 1 m ball is wider than the avatar's arm span overhead). Changing it needs the emotes rebuilt. */
    diameter: 0.8,
    /** Extra lift of the orb above resting on the deck, metres. 0 = on the ground, sphere bottom flush with the deck top. */
    hover: 0,
    /** Deck top must be at least this far above the water, metres. */
    minAboveWater: 0,
    /** Tiles whose centre is closer than this to the Layer 1 spawn are skipped, metres. */
    spawnClear: 64,
    color: [1, 0, 0.565],
    // neon magenta #FF0090 (Luke, Dec 17; was blue [0.15, 0.45, 1])
    /** Emissive strength. Low so it reads as a blue ball, not a glowing light (was 3). */
    glow: 0.25,
    /** Dark outline like the level tiles' inverted-hull 'outline' mesh, thinner (Luke, Dec 17). width = outline thickness in metres. */
    outline: { enabled: true, src: "assets/models/key-orb-outline.glb", width: 0.035 },
    /** true = solid sphere MeshCollider on the physics layer, so the player can't walk through it. */
    collider: true,
    /** Subtle spin, degrees per second. 0 = none (default: the orb sits still on the deck). */
    spinDegPerSec: 0,
    /** Pickup / drop: F (InputAction.IA_SECONDARY) near the orb, the avatar crouches, grabs it with both hands and holds it
     *  overhead; F again puts it down in front (keyOrb.ts).
     *  Emotes: scripts/emotes/make_key_emotes.py (headless Blender + DCL toolkit). Local player only, no sync. */
    pickup: {
      enabled: true,
      /** F reach: horizontal distance from the player to the orb centre, metres. */
      maxDistance: 3,
      /** F reach: max height difference between the player's feet and the orb's deck, metres. */
      verticalTolerance: 2.5,
      /** Proximity pickup (Luke, Dec 17: no more hold F to pick up; walking over the ball starts the pickup). */
      proximity: {
        /** Horizontal distance from the player's feet to the orb centre that starts the pickup, metres. The solid 0.8 m orb
         *  stops the avatar about 0.4 (orb radius) + ~0.4 (avatar radius) = ~0.8 m from its centre, so 1.5 triggers on contact. */
        radius: 1.5,
        /** Max height difference between the player's feet and the orb's deck, metres (level STEP is ~21.5 m, so a deck above /
         *  below never triggers). */
        verticalTolerance: 1.5,
        /** After a drop (F, glide or drown auto-drop) that orb is not picked up again until the player has been at least this far
         *  (horizontal, metres) from it once. */
        rearmDistance: 2.3
      },
      /** Full-body pickup clip, 37 frames at 30 fps (1.23 s): crouch, grab, lift, overhead. */
      pickupSrc: "assets/animations/key_pickup_emote.glb",
      /** Upper-body masked loop (1.03 s): both hands holding the orb over the head, legs free to walk / run. */
      holdSrc: "assets/animations/key_hold_emote.glb",
      /** Seconds after the pickup clip starts when the orb is attached overhead and the hold loop starts (frame 33). */
      pickupS: 1.1,
      /** The player is moved this far from the orb centre (facing it) before the clip; the clip is built for 0.68 m. */
      standDist: 0.68,
      /** Lift above the deck for that movePlayerTo, metres. */
      standLift: 0.02,
      /** movePlayerTo duration (s) for the step to the orb; also the wait before the clip. 0 = instant snap. */
      approachS: 0.25,
      /** Fast jump-to-hands pickup (Luke, Dec 17, "what if it jumps to your hands up?"): seconds for the orb to arc from its
       *  resting spot up into the raised hands. No movement lock / step to the orb / bend-down clip any more. */
      jumpS: 0.3,
      /** Extra height of the parabolic arc at its peak (mid-jump), metres, so the orb pops slightly above the hands. */
      jumpArc: 0.35,
      /** Unused since the jump-to-hands pickup (kept for reference). */
      lockMovement: false,
      /** Where the held orb is attached: 'hand' = right-hand bone (bobs with the walk / idle animation, default),
       *  'head' = head bone (also bobs, steadier), 'position' = avatar root (old behaviour: no bob, drew ~0.57 m low). */
      holdAnchor: "head",
      /** Held orb centre height above the feet, metres. Used for the end of the pickup lift and the start of the drop,
       *  whichever anchor is used. 2.35: head-anchor test (Dec 17) with the centre at ~2.70 floated ~0.35 m above the palms. */
      heldCenterY: 2.4,
      /** 'head': which local axis of the head bone points up in game: 1 = +Y, 2 = -Y, 3 = +Z, 4 = -Z, 5 = +X, 6 = -X. */
      headUpAxis: 1,
      /** 'head': distance along that axis, metres. Head bone ~1.72 above the feet on the rig, held centre ~2.35. */
      headDist: 0.68,
      /** 'nametag': vertical offset of the orb centre from the nametag anchor, metres (x = z = 0). Start -0.20: nametag centre
       *  measured ~2.57 m above the feet in Luke's rear-view screenshot, held orb centre wanted ~2.35 m. Tune with key 2. */
      nametagOffsetY: 0.15,
      /** 'nametag': assumed nametag centre height above the feet, metres (from the same screenshot). Only used so the pickup
       *  lift ends and the drop starts at the held height. */
      nametagHeight: 2.57,
      /** 'hand': orb centre in the right-hand bone's frame, metres [x, y, z]. Sampled from key_hold_emote.glb: puts the
       *  0.6 m orb centred between the palms, bottom on them. z negated (-0.146): the explorer's hand anchor uses the
       *  mirrored z of the glTF bone frame (with +0.146 the orb sat in front of the face). Tune here if it sits off. */
      holdOffset: [-0.204, 0.258, -0.146],
      /** Held-orb placement candidate, 1-based: 1-48 = every signed axis permutation of the measured hand-frame offset
       *  [-0.204, 0.258, 0.146] on the right-hand anchor (2 = the current z-flipped one), 49-51 = head anchor, 52 = position anchor. */
      holdMapIndex: 2,
      /** TEMP debug: while holding, key 2 raises the nametag offset 5 cm (Shift+2 lowers) and the value is shown on screen. */
      debugCycle: false,
      /** 'head': orb centre in the head bone's frame, metres [x, y, z] (head bone at 1.716, orb centre 2.245). */
      headOffset: [0, 0.532, 0.107],
      /** 'position' only: held orb centre above the feet, metres (rig: palms 1.95 + 0.3 radius = 2.245) ... */
      holdY: 2.245,
      /** 'position' only: extra lift, metres (the root anchor drew the orb ~0.57 m low in game). */
      holdLift: 0.65,
      /** Held orb forward offset, metres (position anchor and the drop start). */
      holdFwd: 0,
      /** true = the beacon follows the player while carried; false = hidden once picked up. */
      beaconWhileHeld: false,
      /** Drop (Luke, Dec 17): no put-down clip any more; F releases the orb to fall under gravity (src/systems/gravity.ts).
       *  dropSrc / dropS / dropBlendS / dropDist are unused now (key_putdown_emote.glb kept in assets). */
      dropSrc: "assets/animations/key_putdown_emote.glb",
      dropS: 1.23,
      /** Release point this far in front of the player, metres, so the falling orb clears the head. */
      dropForward: 0.45,
      /** Gravity, m/s^2 (Flagtag flag / trap drops use 15). */
      gravity: 15,
      /** Pickup / drop sounds: pickup = Cryocene assets/sounds/droplogs.mp3 (log knock, trimmed to 0.5 s); drop = Flagtag drop.mp3. */
      sounds: {
        enabled: true,
        /** Achievement chime (Luke, Dec 17, "swap its pick up sound to something more achievement like"): synthesized
         *  ascending bell arpeggio C5-E5-G5-C6, 0.65 s (scripts/sounds/make_orb_pickup_chime.cjs). Old key_pickup.wav kept. */
        pickupSrc: "assets/sounds/orb-pickup-chime.wav",
        dropSrc: "assets/sounds/key_drop.mp3",
        pickupVolume: 1,
        dropVolume: 0.5
      },
      /** Seconds to blend the orb from the held position into the reversed hand path. */
      dropBlendS: 0.25,
      /** The orb is put down this far in front of the player, metres. */
      dropDist: 0.68,
      /** A deck under the drop point counts only if it is within this height of the player's feet, metres. */
      dropDeckReach: 1.5,
      /** On-screen F prompt (src/client/keyPrompt.tsx, Pixelwars hotbar chip style). */
      prompt: {
        enabled: true,
        keyLabel: "F",
        pickupText: "Pick up",
        dropText: "Drop",
        /** Label chip while nothing is in range (the F slot stays visible, idle). */
        idleText: "Interact"
      }
    },
    /** Hold-F charge-to-throw with burnout (Luke, Dec 17, Flagtag blue boomerang charge/burnout model). */
    throw: {
      enabled: true,
      /** Quick-tap threshold (s): releasing F sooner than this performs a normal drop in front of you. */
      tapThresholdSec: 0.15,
      /** Total charge duration before burnout (s), matching Flagtag CHARGE_TIME_SEC = 1.5. */
      chargeTimeSec: 1.5,
      /** Peak / sweet-spot charge fraction (1.25 / 1.5), matching Flagtag CHARGE_PEAK. */
      peakFraction: 1.25 / 1.5,
      /** Red burnout flash duration on the UI (ms), matching Flagtag BURNOUT_FLASH_MS = 400. */
      burnoutFlashMs: 400,
      /** Brief fumble self-stagger on burnout (s). */
      burnoutStaggerSec: 0.6,
      /** Ballistic throw horizontal speed (m/s): light charge -> full charge (~8 m -> ~38 m flat range). */
      minSpeed: 10,
      maxSpeed: 28,
      /** Ballistic throw initial upward loft (m/s): light charge -> full charge. */
      minUpSpeed: 4.5,
      maxUpSpeed: 10.5,
      /** Ballistic gravity (m/s^2). */
      gravity: 18,
      /** Safety cap on ballistic flight time (s) so a thrown orb can never hang forever. */
      maxFlightSec: 15,
      /** Charge sound copied untouched from Flagtag assets/sounds (Luke, Dec 17). Same playback as Flagtag
       *  src/systems/projectile/sound.ts: charge = charge.mp3 once from F-down (no loop, volume 0.25, pitch 0.6), stopped on
       *  release / cancel / burnout. Flagtag has no burnout sound (charge just stops).
       *  Throw sound (Luke, Dec 17, "remove the fire sound and replace it with a satisfying clogck sound"): Flagtag release.mp3
       *  removed; every charged throw release plays the synthesized hollow "clogck" orb-throw-clogck.wav
       *  (scripts/sounds/make_orb_throw_clogck.cjs), pitch rising slightly with charge. Quick tap-drops keep the drop sound. */
      sounds: {
        enabled: true,
        chargeSrc: "assets/sounds/charge.mp3",
        chargeVolume: 0.25,
        chargePitch: 0.6,
        releaseSrc: "assets/sounds/orb-throw-clogck.wav",
        releaseVolume: 0.5,
        /** Throw sound pitch: light charge -> full charge. */
        releasePitchMin: 0.94,
        releasePitchMax: 1.12
      }
    },
    /** Ball roll & bounce physics (Luke, Dec 17, "can we give the ball roll physics?").
     *  Unified simulation for charged throws, burnout fumbles, midair drops, and tap-drops on slopes/bowls. */
    roll: {
      enabled: true,
      /** Vertical restitution on landing bounce (0 = dead stop, 1 = elastic). */
      bounceRestitution: 0.45,
      /** Horizontal velocity retention on each bounce impact (0..1). */
      bounceHorizDamp: 0.85,
      /** Minimum normal impact speed (m/s) to bounce; slower impacts transition straight into rolling. */
      minBounceSpeed: 1.4,
      /** Horizontal restitution when ricocheting off steep walls / piers / parapet curbs. */
      wallRestitution: 0.6,
      /** Rolling deceleration on flat decks (m/s^2). */
      flatFriction: 3.4,
      /** Extra linear velocity damping while rolling (1/s). */
      rollDrag: 0.25,
      /** Extra damping inside a concave bowl (1/s) so the orb settles smoothly into the center without orbiting endlessly. */
      bowlDamp: 2.2,
      /** Multiplier on gravity projected along slopes (ramps & bowls). */
      slopeGravityMult: 1,
      /** Surface normal.y above this is treated as flat ground (not a slope). */
      flatNormalY: 0.985,
      /** Max vertical drop (m) followed continuously while rolling before detaching into an airborne fall off a ledge. */
      stepDownTol: 0.6,
      /** Speed (m/s) below which a rolling orb on flat ground or bowl center settles to sleep (zero per-frame raycasts). */
      sleepSpeed: 0.15,
      /** Safety cap on total active physics simulation time (s). */
      maxSimSec: 25
    },
    /** Layer 2 (Luke, Dec 17): when the water drains to Layer 2, the Layer 2 pink zone becomes a yellow bowl and a yellow orb
     *  with a yellow beacon appears on a dry Layer 2 tile. The yellow orb seated in the yellow bowl hides its beacon.
     *  drainOnSeat true: the yellow orb seated in the yellow bowl drains the water another drainLevels (Layer 2 -> Layer 3). */
    layer2: {
      enabled: true,
      color: [1, 0.878431, 0],
      // vivid yellow #FFE000
      beaconColor: [1, 0.878431, 0],
      // vivid yellow #FFE000
      yellowTileSrc: "assets/models/pinkzone/pinkzone-tile-yellow.glb",
      /** true = the yellow orb seated in the yellow bowl drains the water another drainLevels (Layer 2 -> Layer 3). */
      drainOnSeat: true
    },
    /** Layer 3 (Luke, Dec 17): once the yellow orb is seated and the water has drained to Layer 3, the Layer 3 pink zone becomes
     *  a green bowl and a green orb with a green beacon appears on a dry Layer 3 tile. The green orb seated in the green bowl
     *  hides its beacon. drainOnSeat true: it also drains the water a 3rd time (Layer 3 -> Layer 4 water, never below y = 0). */
    layer3: {
      enabled: true,
      color: [0, 0.901961, 0.356863],
      // neon green #00E65B
      beaconColor: [0, 0.901961, 0.356863],
      // neon green #00E65B
      greenTileSrc: "assets/models/pinkzone/pinkzone-tile-green.glb",
      /** true = the green orb seated in the green bowl drains the water a 3rd time (Layer 3 -> Layer 4 water). */
      drainOnSeat: true
    },
    /** Bluish beacon like the Pixelwars star beacon (Pixelwars src/client/starOrb.ts): two Y-billboard planes with the
     *  gradient / alpha textures (assets/images/key-beacon-*.png, copied from Pixelwars), pulsing, no collider. */
    beacon: {
      enabled: true,
      /** Warm gold (Luke, Dec 17; was blue [0.1, 0.4, 1]). Textures are white, so the colour comes from the material. */
      color: [1, 0, 0.565],
      // neon magenta #FF0090 (Luke, Dec 17; was gold [1.0, 0.75, 0.2])
      /** World Y the beacon top reaches, whatever the orb's deck height (tall enough to show above the highest walkways, ~155 m;
       *  below the haze top ~239 and the 330 m scene limit). Pixelwars star beacon height was a fixed 6.75 m. */
      topY: 230,
      innerWidth: 0.3,
      outerWidth: 1,
      /** Beacon bottom above the deck top, metres. */
      baseY: 0.25,
      innerAlpha: 0.7,
      outerAlpha: 0.35,
      /** Brightness (Flagtag's beacon uses 3.0 / 2.0; Pixelwars star 0.55 / 0.28). */
      innerEmissive: 3,
      outerEmissive: 2,
      pulseSpeed: 2.5,
      pulseRange: 0.15,
      /** Seconds of eased fade-in when it appears. */
      fadeIn: 0.5
    }
  }
};

// src/level/tiles.ts
var N = 0;
var E = 1;
var S = 2;
var W = 3;
var ALL_DIRS = [N, E, S, W];
var OPP = [S, W, N, E];
var DX = [0, 1, 0, -1];
var DZ = [1, 0, -1, 0];
var rotDir = (d, r) => ((d + r) % 4 + 4) % 4;
var TILESETS = {
  tiles16: {
    native: 16,
    rampRise: 5.3835,
    pierDepth: 50,
    models: {
      end: "assets/models/tiles16/tile-end_mass01.glb",
      straight: "assets/models/tiles16/tile-straight_mass01.glb",
      turn: "assets/models/tiles16/tile-turn_mass01.glb",
      fork: "assets/models/tiles16/tile-fork_mass01.glb",
      cross: "assets/models/tiles16/tile-cross_mass01.glb",
      ramp: "assets/models/tiles16/tile-ramp_mass01.glb"
    }
  },
  tiles32: {
    native: 32,
    rampRise: 10.767,
    pierDepth: 159.75,
    // piers lengthened 60 m in SketchUp (tilework/tiles_02_longpiers.skp)
    models: {
      end: "assets/models/tiles16/tile-end_mass01.glb",
      straight: "assets/models/tiles32/tile32-straight.glb",
      turn: "assets/models/tiles32/tile32-turn.glb",
      fork: "assets/models/tiles32/tile32-fork.glb",
      cross: "assets/models/tiles32/tile32-cross.glb",
      ramp: "assets/models/tiles32/tile32-ramp.glb"
    },
    modelScale: { end: 2 }
  }
};
var TILESET = TILESETS[CONFIG.tileSet];
var def = (t, d) => ({ ...d, model: TILESET.models[t], modelScale: TILESET.modelScale?.[t] ?? 1 });
var TILES = {
  end: def("end", { openings: [N] }),
  straight: def("straight", { openings: [N, S] }),
  turn: def("turn", { openings: [N, E] }),
  fork: def("fork", { openings: [N, S, W] }),
  cross: def("cross", { openings: [N, E, S, W] }),
  ramp: def("ramp", { openings: [N, S], isRamp: true, rampHighDir: N })
};
var GROWTH_PRIMARY = [
  "ramp",
  "ramp",
  "ramp",
  "cross",
  "cross",
  "fork",
  "fork",
  "turn",
  "straight"
];
var GROWTH_FALLBACK = ["end"];
var openingsAt = (t, r) => new Set(TILES[t].openings.map((d) => rotDir(d, r)));
var highDirAt = (t, r) => {
  const def2 = TILES[t];
  return def2.isRamp && def2.rampHighDir !== void 0 ? rotDir(def2.rampHighDir, r) : null;
};

// src/level/rng.ts
var _seed = 0;
function setSeed(s) {
  _seed = s | 0;
}
function getSeedState() {
  return _seed;
}
function rand() {
  _seed |= 0;
  _seed = _seed + 1831565813 | 0;
  let t = _seed;
  t = Math.imul(t ^ t >>> 15, t | 1);
  t ^= t + Math.imul(t ^ t >>> 7, t | 61);
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}

// src/level/level.ts
var IS_SKY = true;
var SKY_ALTITUDE = CONFIG.altitude - CONFIG.levelYOffset;
var SKY_LEVEL_COUNT = 3;
var SKY_BASES_ONLY = true;
var SKY_BASE_LINE = true;
var SKY_BASE_SIZE = 1;
var SKY_BASE_MARGIN = 0;
var SKY_PARCELS = CONFIG.parcels;
var SKY_SCENE_M = SKY_PARCELS * 16;
var PLAY_GRID_N = CONFIG.gridSize;
var SKY_EDGE_INSET = (SKY_SCENE_M - PLAY_GRID_N * CONFIG.cellSize) / 2;
if (SKY_EDGE_INSET < 0) throw new Error(`config: parcels (${SKY_PARCELS}) too small for gridSize ${PLAY_GRID_N}; need >= ${PLAY_GRID_N * 2}`);
var SKY_SYMMETRIC = CONFIG.symmetric;
var SKY_CENTRE_HUB = true;
var SKY_BRANCH_DENSITY = 0.6;
var SKY_RAMP_WEIGHT = 3;
var SKY_MAX_TILES = 0;

// src/level/generator.ts
var CELL = CONFIG.cellSize;
var TILE_SCALE = CELL / TILESET.native;
var SCENE_SIZE = IS_SKY ? SKY_SCENE_M : 176;
var EDGE_INSET = IS_SKY ? SKY_EDGE_INSET : 0;
var GRID_W = Math.floor((SCENE_SIZE - 2 * EDGE_INSET) / CELL);
var GRID_H = Math.floor((SCENE_SIZE - 2 * EDGE_INSET) / CELL);
var MAZE_ORIGIN = (SCENE_SIZE - GRID_W * CELL) / 2;
var STEP = TILESET.rampRise * TILE_SCALE;
var BASE_Y = IS_SKY ? SKY_ALTITUDE : 0;
var LINE_MODE = IS_SKY && SKY_BASES_ONLY && SKY_BASE_LINE;
var MIN_Y = LINE_MODE ? BASE_Y - STEP : BASE_Y;
var MAX_Y = IS_SKY ? BASE_Y + (SKY_LEVEL_COUNT - 1) * STEP + 0.5 : 40;
var grid = /* @__PURE__ */ new Map();
var placeCounter = 0;
var key = (x, z, y) => `${x},${z},${Math.round(y * 1e3) / 1e3}`;
var inBounds = (x, z) => x >= 0 && x < GRID_W && z >= 0 && z < GRID_H;
function resetGrid() {
  grid.clear();
  placeCounter = 0;
}
function getPlacedTilesInOrder() {
  return [...grid.values()].sort((a, b) => a.order - b.order);
}
var ROT_OFFSET = [
  [0, 0],
  // r=0: no offset
  [0, CELL],
  // r=1: 90° CW
  [CELL, CELL],
  // r=2: 180°
  [CELL, 0]
  // r=3: 270° CW
];
function canPlace(t, r, x, z, y) {
  if (grid.has(key(x, z, y))) return false;
  const opens = openingsAt(t, r);
  const highDir = highDirAt(t, r);
  const iAmRamp = !!TILES[t].isRamp;
  const above = grid.get(key(x, z, y + STEP));
  if (above?.type === "ramp" && !iAmRamp) return false;
  if (iAmRamp && above && above.type !== "ramp") return false;
  if (iAmRamp && above?.type === "ramp" && above.r !== r) return false;
  const below = grid.get(key(x, z, y - STEP));
  if (iAmRamp && below?.type === "ramp" && below.r !== r) return false;
  if (!iAmRamp && below?.type === "ramp") return false;
  if (iAmRamp) {
    for (const d of ALL_DIRS) {
      if (d % 2 !== r % 2) continue;
      const nx = x + DX[d], nz = z + DZ[d];
      if (!inBounds(nx, nz)) continue;
      for (const dy of [STEP, -STEP]) {
        const nb = grid.get(key(nx, nz, y + dy));
        if (nb?.type !== "ramp") continue;
        if (nb.r !== r) return false;
      }
    }
  }
  if (iAmRamp) {
    for (const d of ALL_DIRS) {
      const nx = x + DX[d], nz = z + DZ[d];
      if (!inBounds(nx, nz)) continue;
      const nb = grid.get(key(nx, nz, y));
      if (nb?.type !== "ramp") continue;
      const nbHigh = highDirAt(nb.type, nb.r);
      const mePointsAtNb = highDir === d;
      const nbPointsAtMe = nbHigh === OPP[d];
      if (!mePointsAtNb && !nbPointsAtMe) continue;
      if (nb.r === r) continue;
      if (mePointsAtNb && nbPointsAtMe) continue;
      return false;
    }
  }
  if (iAmRamp && highDir !== null) {
    const tx = x + DX[highDir];
    const tz = z + DZ[highDir];
    if (inBounds(tx, tz)) {
      const targetBelow = grid.get(key(tx, tz, y));
      if (targetBelow?.type === "ramp" && targetBelow.r !== r) return false;
    }
  }
  if (iAmRamp) {
    for (const d of opens) {
      const nx = x + DX[d], nz = z + DZ[d];
      if (!inBounds(nx, nz)) continue;
      const ny = highDir === d ? y + STEP : y;
      const nb = grid.get(key(nx, nz, ny));
      if (nb?.type === "ramp") return false;
      if (ny >= MIN_Y + STEP - 1e-3) {
        const under = grid.get(key(nx, nz, ny - STEP));
        if (under?.type === "ramp" && highDirAt(under.type, under.r) === OPP[d]) return false;
      }
    }
  }
  for (const d of ALL_DIRS) {
    const isOpen = opens.has(d);
    const nx = x + DX[d], nz = z + DZ[d];
    if (!inBounds(nx, nz)) {
      if (isOpen) return false;
      continue;
    }
    const myY = highDir === d ? y + STEP : y;
    if (myY > MAX_Y) return false;
    const back = OPP[d];
    const nb1 = grid.get(key(nx, nz, myY));
    if (nb1) {
      const nb1Opens = openingsAt(nb1.type, nb1.r);
      const nb1High = highDirAt(nb1.type, nb1.r);
      if (nb1High === back) {
        if (isOpen) {
          if (myY < MIN_Y + STEP - 1e-3) return false;
          const under = grid.get(key(nx, nz, myY - STEP));
          if (!under || under.type !== "ramp" || highDirAt(under.type, under.r) !== back) return false;
        }
      } else {
        if (nb1Opens.has(back) !== isOpen) return false;
      }
    }
    if (highDir === d) {
      const nbAtY = grid.get(key(nx, nz, y));
      if (nbAtY) {
        const nbAtYOpens = openingsAt(nbAtY.type, nbAtY.r);
        const nbAtYHigh = highDirAt(nbAtY.type, nbAtY.r);
        if (nbAtYOpens.has(back) && nbAtYHigh !== back) return false;
      }
    }
    if (myY >= MIN_Y + STEP - 1e-3) {
      const nb2 = grid.get(key(nx, nz, myY - STEP));
      if (nb2?.type === "ramp") {
        const nb2High = highDirAt(nb2.type, nb2.r);
        if (nb2High === back) {
          if (!isOpen) return false;
        } else {
          if (isOpen) return false;
        }
      }
    }
  }
  return true;
}
function placeTile(t, r, x, z, y) {
  y = Math.round(y * 1e3) / 1e3;
  grid.set(key(x, z, y), { type: t, r, x, z, y, order: placeCounter++ });
}
function validate() {
  for (const p of grid.values()) {
    const opens = openingsAt(p.type, p.r);
    const highDir = highDirAt(p.type, p.r);
    for (const d of ALL_DIRS) {
      if (!opens.has(d)) continue;
      const nx = p.x + DX[d], nz = p.z + DZ[d];
      if (!inBounds(nx, nz)) return false;
      const ny = highDir === d ? p.y + STEP : p.y;
      const back = OPP[d];
      const nb1 = grid.get(key(nx, nz, ny));
      let connected = false;
      if (nb1) {
        const nb1Opens = openingsAt(nb1.type, nb1.r);
        const nb1High = highDirAt(nb1.type, nb1.r);
        if (nb1High !== back && nb1Opens.has(back)) connected = true;
      }
      if (!connected && ny >= MIN_Y + STEP - 1e-3) {
        const nb2 = grid.get(key(nx, nz, ny - STEP));
        if (nb2 && highDirAt(nb2.type, nb2.r) === back) connected = true;
      }
      if (!connected) return false;
    }
  }
  return true;
}
function shuffle(a) {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}
function frontierFrom(p, into) {
  const opens = openingsAt(p.type, p.r);
  const highDir = highDirAt(p.type, p.r);
  for (const d of ALL_DIRS) {
    if (!opens.has(d)) continue;
    const nx = p.x + DX[d], nz = p.z + DZ[d];
    if (!inBounds(nx, nz)) continue;
    const ny = highDir === d ? p.y + STEP : p.y;
    if (ny > MAX_Y) continue;
    if (!grid.has(key(nx, nz, ny))) into.push({ x: nx, z: nz, y: ny });
  }
}
function generate() {
  if (IS_SKY) {
    generateSky();
    return;
  }
  const frontier = [];
  const cx = Math.floor(GRID_W / 2);
  const cz = Math.floor(GRID_H / 2);
  if (canPlace("cross", 0, cx, cz, 0)) {
    placeTile("cross", 0, cx, cz, 0);
    frontierFrom(grid.get(key(cx, cz, 0)), frontier);
  }
  let safety = 5e3;
  while (frontier.length > 0 && safety-- > 0) {
    const minY = Math.min(...frontier.map((f2) => f2.y));
    const candidates = [];
    for (let i = 0; i < frontier.length; i++) if (frontier[i].y === minY) candidates.push(i);
    const idx = candidates[Math.floor(rand() * candidates.length)];
    const f = frontier.splice(idx, 1)[0];
    if (grid.has(key(f.x, f.z, f.y))) continue;
    let placed = false;
    for (const pool of [GROWTH_PRIMARY, GROWTH_FALLBACK]) {
      for (const t of shuffle(pool)) {
        for (const r of shuffle([0, 1, 2, 3])) {
          if (canPlace(t, r, f.x, f.z, f.y)) {
            placeTile(t, r, f.x, f.z, f.y);
            frontierFrom(grid.get(key(f.x, f.z, f.y)), frontier);
            placed = true;
            break;
          }
        }
        if (placed) break;
      }
      if (placed) break;
    }
  }
}
function* generateWithRetrySteps(startSeed, maxAttempts = CONFIG.gen.maxSeedAttempts) {
  for (let i = 0; i < maxAttempts; i++) {
    const trySeed = startSeed + i;
    setSeed(trySeed);
    resetGrid();
    if (LINE_MODE && baseLineFits()) yield* layBaseLineSteps();
    else generate();
    if (grid.size > 0 && validate() && (!IS_SKY || SKY_BASES_ONLY || allTilesConnected())) return trySeed;
    yield;
  }
  return null;
}
function startGenJob(startSeed) {
  const it = generateWithRetrySteps(startSeed);
  let saved = [];
  let savedCounter = 0;
  let savedRng = 0;
  let savedFallback = false;
  let ms2 = 0, slices = 0, steps = 0;
  let result = null;
  let dead = false;
  return {
    startSeed,
    get dead() {
      return dead;
    },
    step(budgetMs) {
      if (result || dead) return result;
      const outer = { tiles: [...grid.entries()], counter: placeCounter, rng: getSeedState(), fallback: usedFallback };
      grid.clear();
      for (const [k, p] of saved) grid.set(k, p);
      placeCounter = savedCounter;
      setSeed(savedRng);
      usedFallback = savedFallback;
      const t02 = Date.now();
      slices++;
      try {
        let r;
        do {
          r = it.next();
          steps++;
        } while (!r.done && Date.now() - t02 < budgetMs);
        ms2 += Date.now() - t02;
        if (r.done) {
          result = { startSeed, winning: r.value, fallback: usedFallback, tiles: getPlacedTilesInOrder(), ms: ms2, slices, steps };
        } else {
          saved = [...grid.entries()];
          savedCounter = placeCounter;
          savedRng = getSeedState();
          savedFallback = usedFallback;
        }
      } catch (e) {
        dead = true;
        console.log("[Gen] background job failed: " + String(e));
      } finally {
        grid.clear();
        for (const [k, p] of outer.tiles) grid.set(k, p);
        placeCounter = outer.counter;
        setSeed(outer.rng);
        usedFallback = outer.fallback;
      }
      return result;
    }
  };
}
function mirrorCell(x, z) {
  return [GRID_W - 1 - x, GRID_H - 1 - z];
}
var BASE_X0 = Math.floor(GRID_W / 2) - Math.floor(SKY_BASE_SIZE / 2);
function spawnAnchor(team) {
  const size = SKY_BASE_SIZE;
  const m = SKY_BASE_MARGIN;
  if (SKY_BASES_ONLY) {
    if (team === 2) return [GRID_W - size - m, GRID_H - size - m];
    if (team === 3) return [GRID_W - size - m, m];
    if (team === 4) return [m, GRID_H - size - m];
    return [m, m];
  }
  if (team === 2) return [BASE_X0, GRID_H - size - m];
  if (team === 3) return [GRID_W - size - m, BASE_X0];
  if (team === 4) return [m, BASE_X0];
  return [BASE_X0, m];
}
function baseCells(team) {
  const out = [];
  if (team !== 1 && team !== 2 && team !== 3 && team !== 4) return out;
  const [x0, z0] = spawnAnchor(team);
  for (let i = 0; i < SKY_BASE_SIZE; i++) {
    for (let j = 0; j < SKY_BASE_SIZE; j++) out.push([x0 + i, z0 + j]);
  }
  return out;
}
function baseTeamOfTile(tx, tz, ty) {
  if (!IS_SKY || Math.abs(ty - BASE_Y) > 0.01) return 0;
  for (const team of [1, 2]) {
    for (const [x, z] of baseCells(team)) if (x === tx && z === tz) return team;
  }
  return 0;
}
function linkedNeighbours(p) {
  const out = [];
  const opens = openingsAt(p.type, p.r);
  const highDir = highDirAt(p.type, p.r);
  for (const d of opens) {
    const nx = p.x + DX[d], nz = p.z + DZ[d];
    if (!inBounds(nx, nz)) continue;
    const ny = highDir === d ? p.y + STEP : p.y;
    const back = OPP[d];
    const nb1 = grid.get(key(nx, nz, ny));
    if (nb1 && highDirAt(nb1.type, nb1.r) !== back && openingsAt(nb1.type, nb1.r).has(back)) {
      out.push(nb1);
      continue;
    }
    const nb2 = grid.get(key(nx, nz, ny - STEP));
    if (nb2 && highDirAt(nb2.type, nb2.r) === back) out.push(nb2);
  }
  return out;
}
function reachableFrom(start2) {
  const seen = /* @__PURE__ */ new Set([start2]);
  const q2 = [start2];
  while (q2.length) {
    for (const n of linkedNeighbours(q2.pop())) if (!seen.has(n)) {
      seen.add(n);
      q2.push(n);
    }
  }
  return seen;
}
function basesConnected() {
  const [rx, rz] = baseCells(1)[0];
  const [bx, bz] = baseCells(2)[0];
  const red = grid.get(key(rx, rz, BASE_Y)), blue = grid.get(key(bx, bz, BASE_Y));
  if (!red || !blue) return false;
  return reachableFrom(red).has(blue);
}
function allTilesConnected() {
  const [rx, rz] = baseCells(1)[0];
  const red = grid.get(key(rx, rz, BASE_Y));
  if (!red) return false;
  return reachableFrom(red).size === grid.size && basesConnected();
}
function placeSym(t, r, x, z, y) {
  const [mx, mz] = mirrorCell(x, z);
  const mr = (r + 2) % 4;
  if (mx === x && mz === z) {
    if (TILES[t].isRamp) return false;
    const a = openingsAt(t, r), b = openingsAt(t, mr);
    if (a.size !== b.size || [...a].some((d) => !b.has(d))) return false;
    if (!canPlace(t, r, x, z, y)) return false;
    placeTile(t, r, x, z, y);
    return true;
  }
  if (!canPlace(t, r, x, z, y)) return false;
  placeTile(t, r, x, z, y);
  if (!canPlace(t, mr, mx, mz, y)) {
    grid.delete(key(x, z, y));
    placeCounter--;
    return false;
  }
  placeTile(t, mr, mx, mz, y);
  return true;
}
function skyPrimaryPool() {
  const pool = [];
  for (let i = 0; i < SKY_RAMP_WEIGHT; i++) pool.push("ramp");
  return pool.concat(GROWTH_PRIMARY.filter((t) => t !== "ramp"));
}
function generateSky() {
  const frontier = [];
  const pushFrontierAt = (x, z, y) => {
    const p = grid.get(key(x, z, y));
    if (p) frontierFrom(p, frontier);
    const [mx, mz] = mirrorCell(x, z);
    const m = grid.get(key(mx, mz, y));
    if (m && m !== p) frontierFrom(m, frontier);
  };
  if (SKY_BASES_ONLY) {
    if (SKY_BASE_LINE && baseLineFits()) {
      layBaseLine();
      return;
    }
    placeRings();
    return;
  }
  for (const [x, z] of baseCells(1)) {
    if (!grid.has(key(x, z, BASE_Y))) placeSym("cross", 0, x, z, BASE_Y);
  }
  const hubCells = [];
  if (SKY_CENTRE_HUB) {
    const hx = Math.floor(GRID_W / 2) - 1, hz = Math.floor(GRID_H / 2) - 1;
    for (const [x, z] of [[hx, hz], [hx + 1, hz], [hx, hz + 1], [hx + 1, hz + 1]]) {
      hubCells.push([x, z]);
      if (!grid.has(key(x, z, BASE_Y))) placeSym("cross", 0, x, z, BASE_Y);
    }
  }
  for (const p of [...grid.values()]) frontierFrom(p, frontier);
  const primary = skyPrimaryPool();
  const tryPlace = (f, pools) => {
    for (const pool of pools) {
      for (const t of shuffle(pool)) {
        for (const r of shuffle([0, 1, 2, 3])) {
          if (placeSym(t, r, f.x, f.z, f.y)) {
            pushFrontierAt(f.x, f.z, f.y);
            return true;
          }
        }
      }
    }
    return false;
  };
  const capReached = () => SKY_MAX_TILES > 0 && grid.size >= SKY_MAX_TILES;
  const [rbx, rbz] = baseCells(1)[0];
  const goal = hubCells.length ? hubCells[0] : baseCells(2)[0];
  const half = (x, z) => z >= GRID_H / 2 ? mirrorCell(x, z) : [x, z];
  const score = (f) => {
    const [x, z] = half(f.x, f.z);
    const dBase = Math.abs(x - rbx) + Math.abs(z - rbz);
    const dGoal = Math.abs(x - goal[0]) + Math.abs(z - goal[1]);
    return dBase + dGoal + (f.y - BASE_Y) / STEP * 0.5 + rand() * 0.9;
  };
  let guard = 2e3;
  while (!basesConnected() && frontier.length && guard-- > 0 && !capReached()) {
    let bi = 0, bs = Infinity;
    for (let i = 0; i < frontier.length; i++) {
      const s = score(frontier[i]);
      if (s < bs) {
        bs = s;
        bi = i;
      }
    }
    const f = frontier.splice(bi, 1)[0];
    if (grid.has(key(f.x, f.z, f.y))) continue;
    tryPlace(f, [primary]);
  }
  guard = 5e3;
  while (frontier.length && guard-- > 0) {
    const minY = Math.min(...frontier.map((f2) => f2.y));
    const candidates = [];
    for (let i = 0; i < frontier.length; i++) if (frontier[i].y === minY) candidates.push(i);
    const f = frontier.splice(candidates[Math.floor(rand() * candidates.length)], 1)[0];
    if (grid.has(key(f.x, f.z, f.y))) continue;
    const branch = !capReached() && rand() < SKY_BRANCH_DENSITY;
    tryPlace(f, branch ? [primary, GROWTH_FALLBACK] : [GROWTH_FALLBACK, primary]);
  }
}
var NET_ATTEMPTS = CONFIG.gen.netAttempts;
var NET_MIN_COVERAGE = CONFIG.gen.minCoverage;
var NET_SCALE = (GRID_W * GRID_H - 2) / 62;
var NET_CANDIDATES = CONFIG.gen.netCandidates;
var THIN_MAX = CONFIG.gen.thinMax;
var NET_SCORE_JITTER = 10;
var NET_APRON = CONFIG.gen.apron;
var usedFallback = false;
var baseLineFits = () => SKY_BASE_SIZE === 1 && GRID_W === GRID_H && GRID_W >= 4 && SKY_BASE_MARGIN === 0;
function tileFor(need) {
  for (const t of ["straight", "turn", "fork", "cross", "end"]) {
    for (let r = 0; r < 4; r++) {
      const o = openingsAt(t, r);
      if (o.size === need.size && [...need].every((d) => o.has(d))) return { t, r };
    }
  }
  return null;
}
var ck = (x, z) => `${x},${z}`;
var ek = (a, b) => a < b ? `${a}|${b}` : `${b}|${a}`;
var mk = (c) => {
  if (!SKY_SYMMETRIC) return c;
  const [x, z] = c.split(",").map(Number);
  const [mx, mz] = mirrorCell(x, z);
  return ck(mx, mz);
};
function fixedEdges() {
  const out = [];
  for (const team of [1, 2]) {
    const ring = baseCells(team);
    const inRing = (x, z) => ring.some(([a, b]) => a === x && b === z);
    for (const [x, z] of ring) for (const d of ALL_DIRS) {
      const nx = x + DX[d], nz = z + DZ[d];
      if (!inBounds(nx, nz)) continue;
      if (inRing(nx, nz) && ck(x, z) > ck(nx, nz)) continue;
      out.push([ck(x, z), ck(nx, nz)]);
    }
  }
  return out;
}
function netAttempt() {
  const base = new Set(baseCells(1).concat(baseCells(2)).map(([x, z]) => ck(x, z)));
  const fixed = fixedEdges();
  const protectedCells = new Set(base);
  for (const [a, b] of fixed) {
    protectedCells.add(a);
    protectedCells.add(b);
  }
  const nearBase = (x, z) => baseCells(1).concat(baseCells(2)).some(([a, b]) => Math.abs(a - x) + Math.abs(b - z) <= NET_APRON);
  const level2 = /* @__PURE__ */ new Map();
  for (let x = 0; x < GRID_W; x++) for (let z = 0; z < GRID_H; z++) level2.set(ck(x, z), 0);
  const blobLevels = [];
  for (const l of [1, -1]) {
    const k = 2 + Math.floor(rand() * 2);
    for (let b = 0; b < k; b++) blobLevels.push(l);
  }
  if (!SKY_SYMMETRIC) {
    const free = (c) => {
      const [x, z] = c.split(",").map(Number);
      return level2.get(c) === 0 && !protectedCells.has(c) && !nearBase(x, z);
    };
    const regions = [];
    for (const l of [1, -1]) {
      const k = 1 + Math.floor(rand() * 2);
      for (let b = 0; b < k; b++) regions.push(l);
    }
    for (const l of shuffle(regions)) {
      const starts = shuffle([...level2.keys()].filter(free));
      if (!starts.length) break;
      const want = VERT_REGION_MIN + Math.floor(rand() * (VERT_REGION_MAX - VERT_REGION_MIN + 1));
      const got = [starts[0]];
      level2.set(starts[0], l);
      while (got.length < want) {
        const fr = [];
        for (const c of got) {
          const [x, z] = c.split(",").map(Number);
          for (const d of ALL_DIRS) {
            const nb2 = ck(x + DX[d], z + DZ[d]);
            if (inBounds(x + DX[d], z + DZ[d]) && free(nb2)) fr.push(nb2);
          }
        }
        if (!fr.length) break;
        const nb = fr[Math.floor(rand() * fr.length)];
        level2.set(nb, l);
        got.push(nb);
      }
    }
  }
  if (SKY_SYMMETRIC) for (const l of shuffle(blobLevels)) {
    {
      const span = Math.max(1, Math.floor(GRID_W / 2) - 1);
      const bMin = GRID_W <= 5 ? 1 : 2, bSpan = GRID_W <= 5 ? span + 1 : span;
      const w2 = bMin + Math.floor(rand() * bSpan), h = bMin + Math.floor(rand() * bSpan);
      const x0 = Math.floor(rand() * (GRID_W - w2 + 1)), z0 = Math.floor(rand() * (GRID_H - h + 1));
      for (let x = x0; x < x0 + w2; x++) for (let z = z0; z < z0 + h; z++) {
        const c = ck(x, z);
        if (protectedCells.has(c) || nearBase(x, z)) continue;
        level2.set(c, l);
        level2.set(mk(c), l);
      }
    }
  }
  const ramp = /* @__PURE__ */ new Map();
  const maxRamps = SKY_SYMMETRIC ? Math.max(4, 2 * Math.round((3 + Math.floor(rand() * 5)) * NET_SCALE)) : 5 + Math.floor(rand() * 4);
  const cands = [];
  for (const [c, l] of level2) {
    if (protectedCells.has(c)) continue;
    const [x, z] = c.split(",").map(Number);
    for (const d of ALL_DIRS) {
      const hx = x + DX[d], hz = z + DZ[d], lx = x - DX[d], lz = z - DZ[d];
      if (!inBounds(hx, hz) || !inBounds(lx, lz)) continue;
      if (base.has(ck(hx, hz)) || base.has(ck(lx, lz))) continue;
      if (level2.get(ck(hx, hz)) === l + 1 && level2.get(ck(lx, lz)) === l && l + 1 <= 1) cands.push([c, d]);
    }
  }
  const adjRamp = (c) => {
    const [x, z] = c.split(",").map(Number);
    return ALL_DIRS.some((d) => ramp.has(ck(x + DX[d], z + DZ[d])));
  };
  const hiC = shuffle(cands.filter(([c]) => level2.get(c) === 0)), loC = shuffle(cands.filter(([c]) => level2.get(c) === -1));
  const ordered = [];
  for (let i = 0; i < Math.max(hiC.length, loC.length); i++) {
    if (i < hiC.length) ordered.push(hiC[i]);
    if (i < loC.length) ordered.push(loC[i]);
  }
  for (const [c, d] of ordered) {
    if (ramp.size >= maxRamps) break;
    const m = mk(c);
    if (ramp.has(c) || ramp.has(m) || adjRamp(c) || adjRamp(m)) continue;
    const [x, z] = c.split(",").map(Number);
    if (ramp.has(ck(x + DX[d], z + DZ[d])) || ramp.has(ck(x - DX[d], z - DZ[d]))) continue;
    ramp.set(c, d);
    if (m !== c) ramp.set(m, (d + 2) % 4);
  }
  const edges = /* @__PURE__ */ new Set();
  const fixedSet = new Set(fixed.map(([a, b]) => ek(a, b)));
  for (const e of fixedSet) edges.add(e);
  for (let x = 0; x < GRID_W; x++) for (let z = 0; z < GRID_H; z++) {
    const c = ck(x, z);
    if (base.has(c)) continue;
    for (const d of [0, 1]) {
      const nx = x + DX[d], nz = z + DZ[d];
      if (!inBounds(nx, nz)) continue;
      const n = ck(nx, nz);
      if (base.has(n)) continue;
      const rc = ramp.get(c), rn = ramp.get(n);
      if (rc === void 0 && rn === void 0) {
        if (level2.get(c) === level2.get(n)) edges.add(ek(c, n));
      } else if (rc !== void 0 && rn === void 0) {
        if (rc % 2 === d % 2) edges.add(ek(c, n));
      } else if (rn !== void 0 && rc === void 0) {
        if (rn % 2 === d % 2) edges.add(ek(c, n));
      }
    }
  }
  for (const [c, d] of ramp) {
    const [x, z] = c.split(",").map(Number);
    const l = level2.get(c);
    if (level2.get(ck(x + DX[d], z + DZ[d])) !== l + 1 || level2.get(ck(x - DX[d], z - DZ[d])) !== l) return null;
  }
  const active = new Set(level2.keys());
  const nbrs = (c) => {
    const [x, z] = c.split(",").map(Number);
    const out = [];
    for (const d of ALL_DIRS) {
      const n = ck(x + DX[d], z + DZ[d]);
      if (active.has(n) && edges.has(ek(c, n))) out.push(n);
    }
    return out;
  };
  const prune = () => {
    let changed = true;
    while (changed) {
      changed = false;
      for (const c of [...active]) {
        const deg = nbrs(c).length;
        const bad = ramp.has(c) ? deg < 2 : deg < 2;
        if (bad) {
          if (protectedCells.has(c)) return false;
          active.delete(c);
          changed = true;
        }
      }
    }
    return true;
  };
  if (!prune()) return null;
  const [r0x, r0z] = baseCells(1)[0];
  const reach = (from) => {
    const seen = /* @__PURE__ */ new Set([from]);
    const q2 = [from];
    while (q2.length) for (const n of nbrs(q2.pop())) if (!seen.has(n)) {
      seen.add(n);
      q2.push(n);
    }
    return seen;
  };
  const comp = reach(ck(r0x, r0z));
  for (const c of [...active]) if (!comp.has(c)) active.delete(c);
  for (const c of protectedCells) if (!active.has(c)) return null;
  if (!prune()) return null;
  const flatEdges = [...edges].filter((e) => {
    if (fixedSet.has(e)) return false;
    const [a, b] = e.split("|");
    return active.has(a) && active.has(b) && !ramp.has(a) && !ramp.has(b);
  });
  const isL0 = (e) => e.split("|").every((c) => level2.get(c) === 0);
  const target = SKY_SYMMETRIC ? Math.floor(flatEdges.length * rand() * THIN_MAX) : Math.floor(flatEdges.filter(isL0).length * (0.15 + rand() * (THIN_L0_MAX - 0.15)) + flatEdges.filter((e) => !isL0(e)).length * rand() * THIN_MAX);
  let removed = 0;
  const order = SKY_SYMMETRIC ? shuffle(flatEdges) : shuffle(flatEdges.filter(isL0)).concat(shuffle(flatEdges.filter((e) => !isL0(e))));
  for (const e of order) {
    if (removed >= target) break;
    if (!edges.has(e)) continue;
    const [a, b] = e.split("|");
    const me = ek(mk(a), mk(b));
    const ends = [a, b, mk(a), mk(b)];
    edges.delete(e);
    edges.delete(me);
    if (ends.some((c) => nbrs(c).length < 2) || reach(ck(r0x, r0z)).size !== active.size) {
      edges.add(e);
      edges.add(me);
      continue;
    }
    removed += e === me ? 1 : 2;
  }
  const lv = /* @__PURE__ */ new Map(), rp = /* @__PURE__ */ new Map(), es = /* @__PURE__ */ new Set();
  for (const c of active) {
    lv.set(c, level2.get(c));
    if (ramp.has(c)) rp.set(c, ramp.get(c));
  }
  for (const e of edges) {
    const [a, b] = e.split("|");
    if (active.has(a) && active.has(b)) es.add(e);
  }
  return { level: lv, ramp: rp, edges: es };
}
function layNet(n) {
  resetGrid();
  for (const [c, l] of n.level) {
    const [x, z] = c.split(",").map(Number);
    const y = BASE_Y + l * STEP;
    const r = n.ramp.get(c);
    if (r !== void 0) {
      placeTile("ramp", r, x, z, y);
      continue;
    }
    const dirs = /* @__PURE__ */ new Set();
    for (const d of ALL_DIRS) if (n.edges.has(ek(c, ck(x + DX[d], z + DZ[d])))) dirs.add(d);
    const t = dirs.size >= 2 ? tileFor(dirs) : null;
    if (!t) return false;
    placeTile(t.t, t.r, x, z, y);
  }
  return validate() && allTilesConnected() && (SKY_SYMMETRIC ? gridIsSymmetric() : true);
}
function netScore(n) {
  let junctions = 0;
  for (const [c] of n.level) {
    if (n.ramp.has(c)) continue;
    const [x, z] = c.split(",").map(Number);
    if (baseTeamOfTile(x, z, BASE_Y)) continue;
    const deg = ALL_DIRS.filter((d) => n.edges.has(ek(c, ck(x + DX[d], z + DZ[d])))).length;
    if (deg >= 3) junctions++;
  }
  const v = verticality(n);
  return junctions + n.ramp.size * 1.5 + n.level.size * 0.3 + (SKY_SYMMETRIC ? 0 : 12 * v.share);
}
var VERT_MIN_SHARE = CONFIG.gen.vertMinShare;
var VERT_MIN_EACH = CONFIG.gen.vertMinEach;
var VERT_MIN_RAMPS = CONFIG.gen.vertMinRamps;
var VERT_REGION_MIN = 3;
var VERT_REGION_MAX = 6;
var THIN_L0_MAX = 0.5;
function verticality(n) {
  let off = 0, tot = 0, hi = 0, lo = 0;
  for (const [c, l] of n.level) {
    const [x, z] = c.split(",").map(Number);
    if (baseTeamOfTile(x, z, BASE_Y)) continue;
    tot++;
    const r = n.ramp.has(c);
    if (r || l !== 0) off++;
    if (!r && l === 1) hi++;
    if (!r && l === -1) lo++;
  }
  return { share: tot ? off / tot : 0, hi, lo, ramps: n.ramp.size };
}
function verticalOk(n) {
  if (SKY_SYMMETRIC) return true;
  const v = verticality(n);
  return v.share >= VERT_MIN_SHARE && v.hi >= VERT_MIN_EACH && v.lo >= VERT_MIN_EACH && v.ramps >= VERT_MIN_RAMPS;
}
function netJunctions(n) {
  let j = 0;
  for (const [c] of n.level) {
    if (n.ramp.has(c)) continue;
    const [x, z] = c.split(",").map(Number);
    if (baseTeamOfTile(x, z, BASE_Y)) continue;
    if (ALL_DIRS.filter((d) => n.edges.has(ek(c, ck(x + DX[d], z + DZ[d])))).length >= 3) j++;
  }
  return j;
}
var NET_MIN_JUNCTIONS = Math.round(12 * NET_SCALE);
function layBaseLine() {
  const it = layBaseLineSteps();
  while (!it.next().done) {
  }
}
function* layBaseLineSteps() {
  if (!baseLineFits()) return;
  usedFallback = false;
  let best = null, bestScore = -1, found = 0;
  for (let i = 0; i < NET_ATTEMPTS && found < NET_CANDIDATES; i++) {
    if (i > 0) yield;
    const n = netAttempt();
    if (!n || !layNet(n)) continue;
    const lv = new Set(n.level.values());
    if (!lv.has(1) || !lv.has(-1)) continue;
    if (netJunctions(n) < NET_MIN_JUNCTIONS) continue;
    if (!verticalOk(n)) {
      vertMisses++;
      continue;
    }
    if ([...n.level.keys()].length - 2 < NET_MIN_COVERAGE * (GRID_W * GRID_H - 2)) continue;
    if (CONFIG.gen.requireTeleporterPair && teleportPairs().length !== 1) {
      tpMisses++;
      continue;
    }
    if (CONFIG.gen.requireFairness && !SKY_SYMMETRIC && !fairnessOk()) {
      fairMisses++;
      continue;
    }
    found++;
    const sc = netScore(n) + rand() * NET_SCORE_JITTER;
    if (sc > bestScore) {
      best = n;
      bestScore = sc;
    }
  }
  if (best && layNet(best)) return;
  if (FALLBACK_NET) layFallback();
  else {
    resetGrid();
    usedFallback = true;
  }
}
var FALLBACKS = {
  // 5×5 asymmetric (SKY_SYMMETRIC=false) with the verticality gate, seed 7919, passes verify-graph.
  "5x5": {
    cells: ["0,0,0", "0,1,0", "0,2,-1,2", "0,3,-1", "0,4,-1", "1,0,0", "1,1,-1,2", "1,2,-1", "1,3,-1", "1,4,-1", "2,0,0,1", "2,3,-1,1", "3,0,1", "3,1,1", "3,2,0,2", "3,3,0", "3,4,0", "4,0,1", "4,1,1", "4,3,0", "4,4,0"],
    edges: ["0,0|0,1", "0,0|1,0", "0,1|0,2", "0,2|0,3", "0,3|0,4", "0,4|1,4", "1,0|2,0", "1,0|1,1", "1,1|1,2", "1,2|1,3", "1,3|1,4", "1,3|2,3", "2,0|3,0", "2,3|3,3", "3,0|4,0", "3,0|3,1", "3,1|3,2", "3,1|4,1", "3,2|3,3", "3,3|3,4", "3,3|4,3", "3,4|4,4", "4,0|4,1", "4,3|4,4"]
  },
  // 6×6 symmetric (also valid when asymmetric).
  "6x6": {
    cells: ["0,0,0", "0,1,0", "0,2,0", "0,3,0", "0,4,0", "0,5,0", "1,0,0", "1,1,0", "1,2,0", "1,3,0", "1,4,0", "1,5,0,1", "2,0,0,1", "2,1,-1", "2,2,-1", "2,3,-1", "2,4,-1,3", "2,5,1", "3,0,1", "3,1,-1,1", "3,2,-1", "3,3,-1", "3,4,-1", "3,5,0,3", "4,0,0,3", "4,1,0", "4,2,0", "4,3,0", "4,4,0", "4,5,0", "5,0,0", "5,1,0", "5,2,0", "5,3,0", "5,4,0", "5,5,0"],
    edges: ["0,0|0,1", "0,0|1,0", "0,1|0,2", "0,1|1,1", "0,2|0,3", "0,2|1,2", "0,3|0,4", "0,3|1,3", "0,4|0,5", "0,4|1,4", "0,5|1,5", "1,0|2,0", "1,0|1,1", "1,1|1,2", "1,2|1,3", "1,3|1,4", "1,4|2,4", "1,5|2,5", "2,0|3,0", "2,1|2,2", "2,1|3,1", "2,2|2,3", "2,2|3,2", "2,3|3,3", "2,4|3,4", "2,5|3,5", "3,0|4,0", "3,1|4,1", "3,2|3,3", "3,3|3,4", "3,5|4,5", "4,0|5,0", "4,1|5,1", "4,1|4,2", "4,2|4,3", "4,2|5,2", "4,3|4,4", "4,3|5,3", "4,4|4,5", "4,4|5,4", "4,5|5,5", "5,0|5,1", "5,1|5,2", "5,2|5,3", "5,3|5,4", "5,4|5,5"]
  }
};
var FALLBACK_NET = FALLBACKS[`${GRID_W}x${GRID_H}`];
function layFallback() {
  usedFallback = true;
  if (!FALLBACK_NET) throw new Error(`no frozen fallback for ${GRID_W}x${GRID_H}`);
  const n = { level: /* @__PURE__ */ new Map(), ramp: /* @__PURE__ */ new Map(), edges: new Set(FALLBACK_NET.edges) };
  for (const s of FALLBACK_NET.cells) {
    const [x, z, l, r] = s.split(",");
    n.level.set(ck(+x, +z), +l);
    if (r !== void 0) n.ramp.set(ck(+x, +z), +r);
  }
  if (!layNet(n)) throw new Error("fallback layout invalid");
}
function gridIsSymmetric() {
  for (const p of grid.values()) {
    const [mx, mz] = mirrorCell(p.x, p.z);
    const q2 = grid.get(key(mx, mz, p.y));
    if (!q2 || q2.type !== p.type) return false;
    const a = [...openingsAt(p.type, p.r)].map((d) => (d + 2) % 4).sort().join(), b = [...openingsAt(q2.type, q2.r)].sort().join();
    if (a !== b) return false;
  }
  return true;
}
function placeRings() {
  const [x0, z0] = baseCells(1)[0];
  const ringRot = (i, j) => j === 0 ? i === 0 ? 0 : 3 : i === 0 ? 1 : 2;
  for (const [x, z] of baseCells(1)) placeSym("turn", ringRot(Math.min(1, x - x0), Math.min(1, z - z0)), x, z, BASE_Y);
}
var TP_TYPE_BONUS = { turn: 2, fork: 0.5, cross: 0 };
var tpMisses = 0;
var FAIR_TOL = 1;
var fairMisses = 0;
var vertMisses = 0;
function fairness() {
  const tiles2 = [...grid.values()];
  const red = tiles2.find((p) => baseTeamOfTile(p.x, p.z, p.y) === 1);
  const blue = tiles2.find((p) => baseTeamOfTile(p.x, p.z, p.y) === 2);
  if (!red || !blue) return null;
  const bfs = (s) => {
    const d = /* @__PURE__ */ new Map([[s, 0]]);
    const q2 = [s];
    for (let i = 0; i < q2.length; i++) for (const n of linkedNeighbours(q2[i])) if (!d.has(n)) {
      d.set(n, d.get(q2[i]) + 1);
      q2.push(n);
    }
    return d;
  };
  const dR = bfs(red), dB = bfs(blue);
  const minTo = (d, set) => Math.min(...set.map((p) => d.get(p) ?? 99));
  const mid = (GRID_W - 1) / 2;
  const cd = (p) => Math.hypot(p.x - mid, p.z - mid);
  const best = Math.min(...tiles2.map(cd));
  const centre2 = tiles2.filter((p) => cd(p) <= best + 0.01);
  const high = tiles2.filter((p) => p.y > BASE_Y + 0.01 && p.type !== "ramp");
  const tp = teleportPairs();
  if (!high.length || tp.length !== 1) return null;
  const ends = tp[0].map((e) => e.tile);
  return {
    centre: Math.abs(minTo(dR, centre2) - minTo(dB, centre2)),
    high: Math.abs(minTo(dR, high) - minTo(dB, high)),
    tele: Math.abs(minTo(dR, ends) - minTo(dB, ends))
  };
}
function fairnessOk() {
  const f = fairness();
  return !!f && f.centre <= FAIR_TOL && f.high <= FAIR_TOL && f.tele <= FAIR_TOL;
}
function teleportPairs() {
  if (!IS_SKY) return [];
  const tiles2 = [...grid.values()];
  const red = tiles2.find((p) => baseTeamOfTile(p.x, p.z, p.y) === 1);
  const blue = tiles2.find((p) => baseTeamOfTile(p.x, p.z, p.y) === 2);
  if (!red || !blue) return [];
  const bfs = (s) => {
    const d = /* @__PURE__ */ new Map([[s, 0]]);
    const q2 = [s];
    for (let i = 0; i < q2.length; i++) for (const n of linkedNeighbours(q2[i])) if (!d.has(n)) {
      d.set(n, d.get(q2[i]) + 1);
      q2.push(n);
    }
    return d;
  };
  const dR = bfs(red), dB = bfs(blue);
  const D = dR.get(blue) ?? 0;
  const isBaseOrExit = (p) => {
    for (const team of [1, 2]) for (const [bx, bz] of baseCells(team)) {
      if (Math.abs(bx - p.x) + Math.abs(bz - p.z) <= 1) return true;
    }
    return false;
  };
  const baseDist = (p) => Math.min(...[1, 2].flatMap((t) => baseCells(t).map(([bx, bz]) => Math.abs(bx - p.x) + Math.abs(bz - p.z))));
  const cands = tiles2.filter((p) => TP_TYPE_BONUS[p.type] !== void 0 && !isBaseOrExit(p) && baseDist(p) >= 2 && dR.has(p) && dB.has(p));
  const score = (p) => {
    const r = dR.get(p), b = dB.get(p);
    const edge = p.x === 0 || p.z === 0 || p.x === GRID_W - 1 || p.z === GRID_H - 1 ? 1 : 0;
    return r + b - D + 0.5 * Math.min(r, b) + edge + TP_TYPE_BONUS[p.type];
  };
  const sorted = cands.slice().sort((a, b) => score(b) - score(a) || a.x - b.x || a.z - b.z);
  const at = (x, z) => cands.find((p) => p.x === x && p.z === z);
  const man = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
  let A, mA;
  if (SKY_SYMMETRIC) {
    const paired = sorted.filter((p) => at(...mirrorCell(p.x, p.z)));
    A = paired.find((p) => man(p, at(...mirrorCell(p.x, p.z))) >= 3);
    if (A) mA = at(...mirrorCell(A.x, A.z));
  } else {
    let bs = -Infinity;
    for (let i = 0; i < sorted.length; i++) for (let j = i + 1; j < sorted.length; j++) {
      const a = sorted[i], b = sorted[j];
      if (man(a, b) < 3) continue;
      const near = (d) => Math.min(d.get(a), d.get(b));
      if (Math.abs(near(dR) - near(dB)) > FAIR_TOL) continue;
      const sc = score(a) + score(b) + (Math.abs(a.y - b.y) > 0.01 ? 1.5 : 0);
      if (sc > bs) {
        bs = sc;
        A = a;
        mA = b;
      }
    }
  }
  if (!A || !mA) return [];
  const end = (p) => {
    const cx = (p.x + 0.5) * CELL + MAZE_ORIGIN, cz = (p.z + 0.5) * CELL + MAZE_ORIGIN;
    const mid = SCENE_SIZE / 2;
    let best = 0, bs = -Infinity;
    for (const d of openingsAt(p.type, p.r)) {
      const s = DX[d] * (mid - cx) + DZ[d] * (mid - cz);
      if (s > bs) {
        bs = s;
        best = d;
      }
    }
    const y = p.y + 1;
    return { tile: p, land: { x: cx + DX[best] * 4, y, z: cz + DZ[best] * 4 }, look: { x: cx + DX[best] * 24, y, z: cz + DZ[best] * 24 } };
  };
  return [[end(A), end(mA)]];
}

// src/level/voids.ts
var SC = CELL / 64;
var HALF = CELL / 2;
var PIER = 5 * TILE_SCALE;
var DECK = 0.25 * TILE_SCALE;
var BANDS = [[0, 9, 32], [9, 12, 28.2], [12, 16, 20.3], [16, 22, 15.6], [22, 31, 11.9]].map(([a, b, r]) => [a * SC, b * SC, r * SC]);
var TAIL_DEPTH = 28 * SC;

// src/level/levelVoids.ts
var lvlOfY = (y) => Math.round((y - MIN_Y) / STEP);
function topDeckLevel(tiles2) {
  let top = -Infinity;
  for (const p of tiles2) top = Math.max(top, lvlOfY(p.y) + (p.type === "ramp" && !p.kind ? 1 : 0));
  return top;
}

// src/level/peakStamp.ts
var r3 = (y) => Math.round(y * 1e3) / 1e3;
var eq = (a, b) => Math.abs(a - b) < 0.01;
var lvlOfY2 = (y) => Math.round((y - MIN_Y) / STEP);
var yOfLvl = (l) => r3(MIN_Y + l * STEP);
var isRamp = (p) => p.type === "ramp" && !p.kind;
var latOf = (p) => p.lat ? 1 : 0;
var ck2 = (lat, x, z) => lat + ":" + x + "," + z;
var inLat = (lat, x, z) => {
  const R = Math.max(0, CONFIG.levels.ring);
  const hi = lat ? CONFIG.gridSize - 2 + R : CONFIG.gridSize - 1 + R;
  return x >= -R && x <= hi && z >= -R && z <= hi;
};
var centre = (lat, x, z) => ({ x: (x + 0.5) * CELL + MAZE_ORIGIN + (lat ? CELL / 2 : 0), z: (z + 0.5) * CELL + MAZE_ORIGIN + (lat ? CELL / 2 : 0) });
var edgeY = (p, d) => r3(p.y + (highDirAt(p.type, p.r) === d ? STEP : 0));
var crossKey = (lat, x, z, d) => lat ? 2 * x + 2 + DX[d] + "," + (2 * z + 2 + DZ[d]) : 2 * x + 1 + DX[d] + "," + (2 * z + 1 + DZ[d]);
function tileFor2(need) {
  for (const t of ["straight", "turn", "fork", "cross"]) for (let r = 0; r < 4; r++) {
    const o = openingsAt(t, r);
    if (o.size === need.size && [...need].every((d) => o.has(d))) return { t, r };
  }
  return null;
}
var DBG = false;
function hash(seed2, k) {
  let s = (Math.imul(seed2 | 0, 2654435761) ^ Math.imul(k + 1, 2654435761)) >>> 0;
  s ^= s >>> 15;
  s = Math.imul(s, 739982445);
  s ^= s >>> 12;
  s = Math.imul(s, 695872825);
  s ^= s >>> 15;
  return (s >>> 0) / 4294967296;
}
var lastInfo = null;
var World = class {
  constructor(tiles2) {
    this.at = /* @__PURE__ */ new Map();
    this.arms = /* @__PURE__ */ new Map();
    this.order = 0;
    this.tiles = tiles2;
    for (const p of tiles2) this.add(p);
    this.order = tiles2.reduce((m, p) => Math.max(m, p.order + 1), 0);
  }
  add(p) {
    if (!p.kind) this.at.set(ck2(latOf(p), p.x, p.z), p);
    else this.at.set(ck2(0, p.x, p.z), p);
    this.rearm(p);
  }
  rearm(p) {
    void p;
  }
  buildArms() {
    this.arms.clear();
    for (const p of this.tiles) {
      if (p.kind) continue;
      const l = latOf(p);
      for (const d of openingsAt(p.type, p.r)) {
        const k = crossKey(l, p.x, p.z, d);
        const a = this.arms.get(k) ?? [];
        a.push({ h: edgeY(p, d), lat: l });
        this.arms.set(k, a);
      }
    }
  }
  get(lat, x, z) {
    return this.at.get(ck2(lat, x, z));
  }
  occupied(lat, x, z) {
    return this.at.has(ck2(lat, x, z));
  }
};
function stampPeak(input, seed2) {
  const t02 = Date.now();
  const info2 = { ok: false, note: "", summit: null, summitTiles: 0, added: 0, joined: 0, lowered: 0, leftStuck: 0, piecesBefore: 0, piecesAfter: 0, ms: 0 };
  lastInfo = info2;
  if (!CONFIG.peakStamp.enabled || input.length < 4) {
    info2.note = "off";
    return input;
  }
  try {
    const out = stamp(input.map((p) => ({ ...p, extra: p.extra ? [...p.extra] : void 0 })), seed2, info2);
    info2.ms = Date.now() - t02;
    return out;
  } catch (e) {
    info2.note = "failed: " + String(e);
    info2.ms = Date.now() - t02;
    return input;
  }
}
function stamp(tiles2, seed2, info2) {
  const PS = CONFIG.peakStamp;
  const top = topDeckLevel(tiles2);
  const band = CONFIG.voids.levelBands[0];
  const lo = top - Math.max(band[0], band[1]);
  const shoulder = top - 1;
  const W2 = new World(tiles2);
  const inL1 = (p) => !p.kind ? lvlOfY2(p.y) >= lo || isRamp(p) && lvlOfY2(p.y) + 1 >= lo : lvlOfY2(p.y) >= lo;
  const adjacency = (ts) => {
    const adj = /* @__PURE__ */ new Map();
    ts.forEach((p) => adj.set(p, /* @__PURE__ */ new Set()));
    const link = (a, b) => {
      adj.get(a).add(b);
      adj.get(b).add(a);
    };
    const mainAt = /* @__PURE__ */ new Map(), shAt = /* @__PURE__ */ new Map();
    for (const p of ts) (p.lat ? shAt : mainAt).set(p.x + "," + p.z, p);
    for (const p of ts) {
      if (p.kind) {
        const sd = rotDir(S, p.r), f = OPP[sd];
        const n = mainAt.get(p.x + DX[sd] + "," + (p.z + DZ[sd]));
        if (n && !n.kind && openingsAt(n.type, n.r).has(OPP[sd]) && eq(edgeY(n, OPP[sd]), p.y)) link(p, n);
        const corner = (side) => {
          const ox = DX[f] + DX[side], oz = DZ[f] + DZ[side];
          return shAt.get(p.x + (ox > 0 ? 0 : -1) + "," + (p.z + (oz > 0 ? 0 : -1)));
        };
        const right = rotDir(f, 1), left = rotDir(f, 3);
        if (p.kind === "transition-b") {
          for (const [T, s] of [[corner(right), left], [corner(left), right]])
            if (T && T.type !== "ramp" && eq(T.y, p.y) && openingsAt(T.type, T.r).has(s)) link(p, T);
        } else {
          const T = p.mirror ? corner(left) : corner(right), side = p.mirror ? right : left;
          if (T && T.type !== "ramp" && eq(T.y, p.y) && (T.extra ?? []).includes(side) && !openingsAt(T.type, T.r).has(side)) link(p, T);
        }
        continue;
      }
      const at = p.lat ? shAt : mainAt;
      for (const d of openingsAt(p.type, p.r)) {
        const q2 = at.get(p.x + DX[d] + "," + (p.z + DZ[d]));
        if (q2 && !q2.kind && openingsAt(q2.type, q2.r).has(OPP[d]) && eq(edgeY(q2, OPP[d]), edgeY(p, d))) link(p, q2);
      }
    }
    return adj;
  };
  const l1Components = () => {
    const l12 = tiles2.filter(inL1);
    const adj = adjacency(tiles2);
    const set = new Set(l12), seen = /* @__PURE__ */ new Set(), comps = [];
    for (const n of l12) {
      if (seen.has(n)) continue;
      const c = [n];
      seen.add(n);
      for (let i = 0; i < c.length; i++) for (const m of adj.get(c[i])) if (set.has(m) && !seen.has(m)) {
        seen.add(m);
        comps.push;
        c.push(m);
      }
      comps.push(c);
    }
    return comps.sort((a, b) => b.length - a.length);
  };
  info2.piecesBefore = l1Components().length;
  W2.buildArms();
  const armFree = (lat, x, z, d, h) => {
    const k = crossKey(lat, x, z, d);
    return !(W2.arms.get(k) ?? []).some((e) => e.lat !== lat && Math.abs(e.h - h) < STEP - 0.01);
  };
  const addArm = (lat, x, z, d, h) => {
    const k = crossKey(lat, x, z, d);
    const a = W2.arms.get(k) ?? [];
    a.push({ h, lat });
    W2.arms.set(k, a);
  };
  const plan = /* @__PURE__ */ new Map();
  const planAt = (lat, x, z) => plan.get(ck2(lat, x, z));
  const free = (lat, x, z) => inLat(lat, x, z) && !W2.occupied(lat, x, z) && !plan.has(ck2(lat, x, z));
  const canOpenExisting = (p, d, h) => {
    if (p.kind || isRamp(p)) return false;
    if (!eq(p.y, h)) return false;
    const o = openingsAt(p.type, p.r);
    if (o.has(d)) return true;
    if (!armFree(latOf(p), p.x, p.z, d, h)) return false;
    return true;
  };
  const openExisting = (p, d) => {
    const o = openingsAt(p.type, p.r);
    if (o.has(d)) return;
    o.add(d);
    const tf = tileFor2(o);
    if (!tf) throw new Error("cannot open existing tile");
    p.type = tf.t;
    p.r = tf.r;
    addArm(latOf(p), p.x, p.z, d, p.y);
  };
  const l1 = tiles2.filter((p) => inL1(p) && !p.kind);
  if (!l1.length) {
    info2.note = "no Layer 1 tiles";
    return tiles2;
  }
  const l1set = new Set(tiles2.filter(inL1));
  const mx = l1.reduce((s, p) => s + centre(latOf(p), p.x, p.z).x, 0) / l1.length;
  const mz = l1.reduce((s, p) => s + centre(latOf(p), p.x, p.z).z, 0) / l1.length;
  let core = l1[0], bestScore = -Infinity;
  for (const p of l1) {
    const c = centre(latOf(p), p.x, p.z);
    let n = 0;
    for (const q2 of l1) {
      const qc = centre(latOf(q2), q2.x, q2.z);
      if (Math.hypot(qc.x - c.x, qc.z - c.z) <= PS.coreRadius * CELL) n++;
    }
    const score = n * 1e3 - Math.hypot(c.x - mx, c.z - mz) / CELL + hash(seed2, p.x * 31 + p.z * 7 + latOf(p)) * 0.5;
    if (score > bestScore) {
      bestScore = score;
      core = p;
    }
  }
  const coreC = centre(latOf(core), core.x, core.z);
  const shoulderY = yOfLvl(shoulder);
  const joinedTiles = /* @__PURE__ */ new Set();
  const networkCells = () => {
    const comps = l1Components();
    const coreComp = comps.find((c) => c.includes(core)) ?? comps[0];
    return { comps, coreComp, set: new Set(coreComp) };
  };
  const neighbourInfo = (lat, x, z, d) => {
    const nx = x + DX[d], nz = z + DZ[d];
    return { nx, nz, ex: W2.get(lat, nx, nz), pl: planAt(lat, nx, nz) };
  };
  const tryJoin = (piece) => {
    const { set } = networkCells();
    for (const lat of [0, 1]) {
      const starts = [];
      for (const p of piece) {
        if (latOf(p) !== lat || p.kind || isRamp(p) || !eq(p.y, shoulderY)) continue;
        for (const d of ALL_DIRS) {
          const nx = p.x + DX[d], nz = p.z + DZ[d];
          if (!free(lat, nx, nz)) continue;
          if (!canOpenExisting(p, d, shoulderY)) continue;
          starts.push({ n: { lat, x: nx, z: nz }, tile: p, d: OPP[d] });
        }
      }
      if (!starts.length) continue;
      if (DBG) console.log("   lat", lat, "starts", starts.length);
      const prev = /* @__PURE__ */ new Map();
      const startOf = /* @__PURE__ */ new Map();
      const q2 = [];
      for (const s of starts) {
        const k = s.n.x + "," + s.n.z;
        if (!prev.has(k)) {
          prev.set(k, null);
          startOf.set(k, { tile: s.tile, d: s.d });
          q2.push(s.n);
        }
      }
      if (DBG) console.log("   bfs start q", q2.length);
      let seenGoal = 0;
      for (let i = 0; i < q2.length; i++) {
        const c = q2[i];
        for (const d of ALL_DIRS) {
          const e = W2.get(lat, c.x + DX[d], c.z + DZ[d]);
          if (DBG && e && set.has(e)) {
            seenGoal++;
            if (seenGoal < 4) console.log("   goal cand", e.x, e.z, e.kind ?? e.type, "y", e.y, "shoulderY", shoulderY, "canOpen", !e.kind && !isRamp(e) && canOpenExisting(e, OPP[d], shoulderY));
          }
          if (e && set.has(e) && !e.kind && !isRamp(e) && eq(e.y, shoulderY) && canOpenExisting(e, OPP[d], shoulderY)) {
            const path = [];
            let k = c.x + "," + c.z;
            while (k) {
              const [x, z] = k.split(",").map(Number);
              path.push({ lat, x, z });
              k = prev.get(k) ?? null;
            }
            path.reverse();
            const s = startOf.get(path[0].x + "," + path[0].z);
            return { path, from: s, to: { tile: e, d: OPP[d] } };
          }
        }
        for (const d of ALL_DIRS) {
          const nx = c.x + DX[d], nz = c.z + DZ[d];
          const k = nx + "," + nz;
          if (prev.has(k) || !free(lat, nx, nz)) continue;
          if (!armFree(lat, c.x, c.z, d, shoulderY)) continue;
          prev.set(k, c.x + "," + c.z);
          startOf.set(k, startOf.get(c.x + "," + c.z));
          q2.push({ lat, x: nx, z: nz });
        }
        if (DBG) console.log("   lat", lat, "visited", q2.length, "goal neighbours seen", seenGoal);
      }
    }
    for (const p of piece) {
      if (p.kind || isRamp(p) || !eq(p.y, shoulderY)) continue;
      for (const d of ALL_DIRS) {
        const e = W2.get(latOf(p), p.x + DX[d], p.z + DZ[d]);
        if (e && set.has(e) && !e.kind && !isRamp(e) && eq(e.y, shoulderY) && canOpenExisting(p, d, shoulderY) && canOpenExisting(e, OPP[d], shoulderY)) {
          openExisting(p, d);
          openExisting(e, OPP[d]);
          return { path: [], from: { tile: p, d }, to: { tile: e, d: OPP[d] } };
        }
      }
    }
    return null;
  };
  const placeFlat = (lat, x, z, lvl) => {
    const c = { lat, x, z, lvl, open: /* @__PURE__ */ new Set(), isNew: true };
    plan.set(ck2(lat, x, z), c);
    return c;
  };
  const linkCells = (a, d) => {
    const A = planAt(a.lat, a.x, a.z);
    A.open.add(d);
    const B = planAt(a.lat, a.x + DX[d], a.z + DZ[d]);
    if (B) B.open.add(OPP[d]);
  };
  const unjoined = [];
  {
    const { comps, coreComp } = networkCells();
    if (DBG) console.log("core", core.x, core.z, latOf(core), "lvl", lvlOfY2(core.y), core.type, "coreComp", coreComp.length, "comps", comps.map((c) => c.length + ":" + c.filter((p) => !p.kind && !isRamp(p) && eq(p.y, shoulderY)).length + "flat6").join(","), "shoulder", shoulder);
    const others = comps.filter((c) => !c.includes(core)).sort((a, b) => b.length - a.length);
    for (const piece of others) {
      const now = networkCells();
      if (now.set.has(piece[0])) continue;
      const j = tryJoin(piece);
      if (!j) {
        unjoined.push(piece);
        if (DBG) console.log("  unjoined piece", piece.length, piece.map((p) => p.x + "," + p.z + (p.lat ? "s" : "m") + " L" + lvlOfY2(p.y) + " " + (p.kind ?? p.type)).join(" "));
        continue;
      }
      if (DBG) console.log("  joined piece", piece.length, "path", j.path.length);
      if (j.path.length) {
        for (const n of j.path) placeFlat(n.lat, n.x, n.z, shoulder);
        for (let i = 0; i + 1 < j.path.length; i++) {
          const a = j.path[i], b = j.path[i + 1];
          const d = ALL_DIRS.find((dd) => a.x + DX[dd] === b.x && a.z + DZ[dd] === b.z);
          linkCells(a, d);
          addArm(a.lat, a.x, a.z, d, shoulderY);
          addArm(a.lat, b.x, b.z, OPP[d], shoulderY);
        }
        const f = j.path[0], l = j.path[j.path.length - 1];
        const fd = ALL_DIRS.find((dd) => f.x + DX[dd] === j.from.tile.x && f.z + DZ[dd] === j.from.tile.z);
        const ld = ALL_DIRS.find((dd) => l.x + DX[dd] === j.to.tile.x && l.z + DZ[dd] === j.to.tile.z);
        planAt(f.lat, f.x, f.z).open.add(fd);
        addArm(f.lat, f.x, f.z, fd, shoulderY);
        planAt(l.lat, l.x, l.z).open.add(ld);
        addArm(l.lat, l.x, l.z, ld, shoulderY);
        openExisting(j.from.tile, OPP[fd]);
        openExisting(j.to.tile, OPP[ld]);
      }
      info2.joined++;
    }
  }
  const topY = yOfLvl(top);
  const summitCells = [];
  let summitRamp = null;
  {
    const cl = latOf(core);
    const cands = [];
    const shapes = [[[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0]], [[0, 0], [0, 1]], [[0, 0]]];
    const R = PS.searchRadius;
    for (const lat of [cl]) {
      for (let ox = core.x - R; ox <= core.x + R; ox++) for (let oz = core.z - R; oz <= core.z + R; oz++) {
        for (let si = 0; si < shapes.length; si++) {
          const cells = shapes[si].map(([dx, dz]) => [ox + dx, oz + dz]);
          if (!cells.every(([x, z]) => free(lat, x, z))) continue;
          for (const [sx, sz] of cells) for (const d of ALL_DIRS) {
            const rx = sx + DX[d], rz = sz + DZ[d];
            if (!free(lat, rx, rz) || cells.some(([x, z]) => x === rx && z === rz)) continue;
            const high = OPP[d];
            const low = d;
            const attachOpts = [];
            for (const e of ALL_DIRS) {
              if (e === high) continue;
              attachOpts.push([rx + DX[e], rz + DZ[e], e]);
            }
            for (const [ax, az, e] of attachOpts) {
              const ex = W2.get(lat, ax, az), pl = planAt(lat, ax, az);
              let okAttach = false;
              if (pl && pl.lvl === shoulder && !pl.rampHigh) okAttach = armFree(lat, rx, rz, e, shoulderY) || true;
              else if (ex && !ex.kind && !isRamp(ex) && eq(ex.y, shoulderY)) okAttach = canOpenExisting(ex, OPP[e], shoulderY);
              if (!okAttach) continue;
              const cc = centre(lat, ox, oz);
              const dist = Math.hypot(cc.x - coreC.x, cc.z - coreC.z) / CELL;
              const score = cells.length * 10 - dist * 2 + hash(seed2, si * 97 + ox * 13 + oz * 5 + d) * 1.5;
              cands.push({ score, cells, ramp: [rx, rz], high, attach: [ax, az] });
            }
          }
        }
      }
    }
    cands.sort((a, b) => b.score - a.score);
    const best = cands[0];
    if (best) {
      const lat = cl;
      for (const [x, z] of best.cells) {
        const c = placeFlat(lat, x, z, top);
        summitCells.push({ lat, x, z });
        void c;
      }
      for (const a of summitCells) for (const d of ALL_DIRS) {
        const b = summitCells.find((q2) => q2.x === a.x + DX[d] && q2.z === a.z + DZ[d]);
        if (b) planAt(lat, a.x, a.z).open.add(d);
      }
      const rc = placeFlat(lat, best.ramp[0], best.ramp[1], shoulder);
      rc.rampHigh = best.high;
      summitRamp = { lat, x: best.ramp[0], z: best.ramp[1], high: best.high };
      const sx = best.ramp[0] + DX[best.high], sz = best.ramp[1] + DZ[best.high];
      planAt(lat, sx, sz).open.add(OPP[best.high]);
      rc.open.add(best.high);
      const [ax, az] = best.attach;
      const e = ALL_DIRS.find((dd) => best.ramp[0] + DX[dd] === ax && best.ramp[1] + DZ[dd] === az);
      rc.open.add(e);
      const pl = planAt(lat, ax, az);
      if (pl) pl.open.add(OPP[e]);
      else openExisting(W2.get(lat, ax, az), OPP[e]);
    } else info2.note += "no summit spot; ";
  }
  info2.summitTiles = summitCells.length;
  {
    const anchors = [...summitCells];
    if (summitRamp) anchors.push({ lat: summitRamp.lat, x: summitRamp.x, z: summitRamp.z });
    anchors.push({ lat: latOf(core), x: core.x, z: core.z });
    const { set } = networkCells();
    let filled = 0;
    for (let round = 0; round < 3 && filled < PS.fillMax; round++) {
      const cands = [];
      const seen = /* @__PURE__ */ new Set();
      for (const a of anchors) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
        if (Math.abs(dx) + Math.abs(dz) === 0 || Math.abs(dx) + Math.abs(dz) > 2) continue;
        const x = a.x + dx, z = a.z + dz, lat = a.lat;
        const k = ck2(lat, x, z);
        if (seen.has(k) || !free(lat, x, z)) continue;
        seen.add(k);
        let touch = 0;
        for (const d of ALL_DIRS) {
          const pl = planAt(lat, x + DX[d], z + DZ[d]), ex = W2.get(lat, x + DX[d], z + DZ[d]);
          if (pl && pl.lvl === shoulder && !pl.rampHigh) touch++;
          else if (ex && set.has(ex) && !ex.kind && !isRamp(ex) && eq(ex.y, shoulderY) && canOpenExisting(ex, OPP[d], shoulderY)) touch++;
        }
        if (!touch) continue;
        const c = centre(lat, x, z);
        cands.push({ lat, x, z, score: touch * 2 - Math.hypot(c.x - coreC.x, c.z - coreC.z) / CELL + hash(seed2, x * 17 + z * 3 + round) });
      }
      cands.sort((a, b) => b.score - a.score);
      for (const c of cands) {
        if (filled >= PS.fillMax) break;
        if (!free(c.lat, c.x, c.z)) continue;
        const cell = placeFlat(c.lat, c.x, c.z, shoulder);
        let links = 0;
        for (const d of ALL_DIRS) {
          const pl = planAt(c.lat, c.x + DX[d], c.z + DZ[d]), ex = W2.get(c.lat, c.x + DX[d], c.z + DZ[d]);
          if (pl && pl !== cell && pl.lvl === shoulder && !pl.rampHigh) {
            cell.open.add(d);
            pl.open.add(OPP[d]);
            links++;
          } else if (ex && set.has(ex) && !ex.kind && !isRamp(ex) && eq(ex.y, shoulderY) && canOpenExisting(ex, OPP[d], shoulderY)) {
            cell.open.add(d);
            openExisting(ex, OPP[d]);
            links++;
          }
        }
        if (!links) {
          plan.delete(ck2(c.lat, c.x, c.z));
          continue;
        }
        filled++;
        anchors.push({ lat: c.lat, x: c.x, z: c.z });
      }
    }
  }
  for (const c of plan.values()) {
    let p;
    if (c.rampHigh !== void 0) {
      p = { type: "ramp", r: c.rampHigh, x: c.x, z: c.z, y: yOfLvl(c.lvl), order: W2.order++, tier: 6 };
    } else {
      let open = c.open;
      if (open.size < 2) {
        const tf2 = open.size === 1 ? null : null;
        void tf2;
      }
      const tf = tileFor2(open);
      if (!tf) {
        if (open.size === 1) {
          const d = [...open][0];
          p = { type: "end", r: d, x: c.x, z: c.z, y: yOfLvl(c.lvl), order: W2.order++, tier: 6 };
        } else if (open.size === 0) {
          plan.delete(ck2(c.lat, c.x, c.z));
          continue;
        } else throw new Error("no tile for openings " + [...open].join(","));
      } else p = { type: tf.t, r: tf.r, x: c.x, z: c.z, y: yOfLvl(c.lvl), order: W2.order++, tier: 6 };
    }
    if (c.lat) p.lat = 1;
    c.tile = p;
    tiles2.push(p);
    W2.at.set(ck2(c.lat, c.x, c.z), p);
    info2.added++;
  }
  {
    const comps = l1Components();
    const coreComp = comps.find((c) => c.includes(core)) ?? comps[0];
    const set = new Set(coreComp);
    for (const comp of comps) {
      if (comp === coreComp) continue;
      void set;
      if (comp.some((p) => p.kind)) {
        info2.leftStuck++;
        continue;
      }
      const hiOf = (p) => lvlOfY2(p.y) + (isRamp(p) ? 1 : 0);
      const k = Math.max(1, Math.max(...comp.map(hiOf)) - lo + 1);
      if (k > 3) {
        info2.leftStuck++;
        continue;
      }
      const snapshot = comp.map((p) => ({ p, y: p.y }));
      for (const p of comp) p.y = r3(p.y - k * STEP);
      if (!socketsOk(tiles2) || comp.some((p) => p.y < MIN_Y - 0.01)) {
        for (const s of snapshot) s.p.y = s.y;
        info2.leftStuck++;
      } else info2.lowered += comp.length;
    }
  }
  info2.piecesAfter = l1Components().length;
  if (summitCells.length) {
    const c = centre(summitCells[0].lat, summitCells[0].x, summitCells[0].z);
    info2.summit = { x: c.x, z: c.z, level: top };
  }
  info2.ok = info2.piecesAfter === 1;
  void l1set;
  void joinedTiles;
  return tiles2;
}
function socketsOk(tiles2) {
  const mainAt = /* @__PURE__ */ new Map(), shAt = /* @__PURE__ */ new Map();
  for (const p of tiles2) (p.lat ? shAt : mainAt).set(p.x + "," + p.z, p);
  for (const p of tiles2) {
    if (p.kind) continue;
    const at = p.lat ? shAt : mainAt;
    for (const d of openingsAt(p.type, p.r)) {
      const q2 = at.get(p.x + DX[d] + "," + (p.z + DZ[d]));
      if (!q2) {
        return false;
      }
      if (q2.kind) continue;
      if (!(openingsAt(q2.type, q2.r).has(OPP[d]) && eq(edgeY(q2, OPP[d]), edgeY(p, d)))) return false;
    }
  }
  return true;
}

// src/level/shift.ts
var SHIFT_MODELS = {
  "transition-a": "assets/models/tiles32/tile32-transition-a.glb",
  "transition-a-mirror": "assets/models/tiles32/tile32-transition-a-mirror.glb",
  "transition-b": "assets/models/tiles32/tile32-transition-b.glb"
};
var r32 = (y) => Math.round(y * 1e3) / 1e3;
var RING = Math.max(0, CONFIG.levels.ring);
var BOUNDS = {
  m: [-RING, GRID_W - 1 + RING, -RING, GRID_H - 1 + RING],
  s: [-RING, GRID_W - 2 + RING, -RING, GRID_H - 2 + RING]
};
var inB = (l, a, b) => a >= BOUNDS[l][0] && a <= BOUNDS[l][1] && b >= BOUNDS[l][2] && b <= BOUNDS[l][3];
var level = (k) => r32(MIN_Y + k * STEP);
var mainEdge = (i, j, d) => 2 * i + 1 + DX[d] + "," + (2 * j + 1 + DZ[d]);
var shiftEdge = (a, b, d) => 2 * a + 2 + DX[d] + "," + (2 * b + 2 + DZ[d]);
var edgeKey = (l, a, b, d) => l === "m" ? mainEdge(a, b, d) : shiftEdge(a, b, d);
var edgeY2 = (p, d) => r32(p.y + (highDirAt(p.type, p.r) === d ? STEP : 0));
function rng(seed2) {
  let s = (Math.imul(seed2 | 0, 2654435761) ^ 1540483477) >>> 0;
  return () => {
    s = s + 1831565813 >>> 0;
    let t = s;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function shuffle2(a, rnd) {
  for (let i = a.length - 1; i > 0; i--) {
    const k = Math.floor(rnd() * (i + 1));
    const t = a[i];
    a[i] = a[k];
    a[k] = t;
  }
  return a;
}
function tileFor3(need) {
  for (const t of ["straight", "turn", "fork", "cross"]) for (let r = 0; r < 4; r++) {
    const o = openingsAt(t, r);
    if (o.size === need.size && [...need].every((d) => o.has(d))) return { t, r };
  }
  return null;
}
var has = (m, k, h, lats) => (m.get(k) ?? []).some((e) => Math.abs(e.h - h) < 0.01 && (!lats || lats.indexOf(e.lat) >= 0));
var addE = (m, k, e) => {
  const l = m.get(k) ?? [];
  l.push(e);
  m.set(k, l);
};
var peakC = null;
var peakR = Infinity;
var fixedPeakC = null;
var cellCentre = (l, a, b) => ({ x: (a + 0.5) * CELL + MAZE_ORIGIN + (l === "s" ? CELL / 2 : 0), z: (b + 0.5) * CELL + MAZE_ORIGIN + (l === "s" ? CELL / 2 : 0) });
var inPeak = (l, a, b, slack = 0) => {
  if (!peakC || peakR === Infinity) return true;
  const c = cellCentre(l, a, b);
  return Math.hypot(c.x - peakC.x, c.z - peakC.z) <= peakR + slack;
};
function denseCentre(all) {
  const lvl = (p) => Math.round((p.y - MIN_Y) / STEP) + (p.type === "ramp" && !p.kind ? 1 : 0);
  const hi = Math.max(...all.map(lvl));
  let pool = all.filter((p) => lvl(p) >= hi - 1);
  if (!pool.length) pool = all;
  const cs = pool.map((p) => cellCentre(p.lat ? "s" : "m", p.x, p.z));
  let best = 0, bestN = -1;
  for (let i = 0; i < cs.length; i++) {
    let n = 0;
    for (const c of cs) if (Math.hypot(c.x - cs[i].x, c.z - cs[i].z) <= 1.6 * CELL) n++;
    if (n > bestN) {
      bestN = n;
      best = i;
    }
  }
  const near = cs.filter((c) => Math.hypot(c.x - cs[best].x, c.z - cs[best].z) <= 1.6 * CELL);
  return { x: near.reduce((s, c) => s + c.x, 0) / near.length, z: near.reduce((s, c) => s + c.z, 0) / near.length };
}
function* findLoop(l, occ, arms, lv, rnd, budget, minUnder, needTop, anchor) {
  const C = CONFIG.shift;
  const [x0, x1, z0, z1] = BOUNDS[l];
  void x0;
  void x1;
  void z0;
  void z1;
  const free = (a, b) => inB(l, a, b) && !occ.has(l + ":" + a + "," + b) && anchor.avoid !== a + "," + b && inPeak(l, a, b);
  const clash = (k, y) => has(arms, k, y);
  const a0 = anchor.a, b0 = anchor.b, e0 = anchor.h;
  const dirs = ALL_DIRS.filter((d) => d !== anchor.forbid);
  const d0 = anchor.d0 ?? dirs[Math.floor(rnd() * dirs.length)];
  if (!free(a0, b0) || !free(a0 + DX[d0], b0 + DZ[d0])) return null;
  if (clash(edgeKey(l, a0, b0, d0), e0)) return null;
  const okLevel = (y) => lv.some((v) => Math.abs(v - y) < 0.01);
  const top = lv[lv.length - 1];
  const visited = /* @__PURE__ */ new Set([a0 + "," + b0, a0 + DX[d0] + "," + (b0 + DZ[d0])]);
  const path = [{ a: a0, b: b0, din: 0, dout: d0, ein: e0, eout: e0 }];
  let found = null;
  const score = (p) => {
    let ramps = 0, under = 0, reachTop = false;
    for (const c of p) {
      if (c.ein !== c.eout) ramps++;
      if ((arms.get(edgeKey(l, c.a, c.b, c.dout)) ?? []).length) under++;
      if (Math.abs(Math.max(c.ein, c.eout) - top) < 0.01) reachTop = true;
    }
    return { ramps, under, reachTop };
  };
  const dfs = function* () {
    if (--budget.n < 0) return true;
    if ((budget.n & 127) === 0) yield;
    const cur = path[path.length - 1];
    const a = cur.a + DX[cur.dout], b = cur.b + DZ[cur.dout];
    const din = OPP[cur.dout], ein = cur.eout;
    const opts = [];
    for (const d of ALL_DIRS) {
      if (d === din) continue;
      opts.push([d, 0]);
      if (d === OPP[din] && !(anchor.secondFlat && path.length === 1)) {
        opts.push([d, STEP]);
        opts.push([d, -STEP]);
      }
    }
    shuffle2(opts, rnd);
    if (rnd() < C.rampBias) opts.sort((x, y) => (y[1] !== 0 ? 1 : 0) - (x[1] !== 0 ? 1 : 0));
    for (const [d, dy] of opts) {
      const eout = r32(ein + dy);
      if (!okLevel(eout)) continue;
      if (dy !== 0 && cur.ein !== cur.eout && !C.rampsInARow) continue;
      const na = a + DX[d], nb = b + DZ[d];
      if (!inB(l, na, nb)) continue;
      if (clash(edgeKey(l, a, b, d), eout)) continue;
      if (na === a0 && nb === b0) {
        if (eout !== e0 || OPP[d] === d0 || OPP[d] === anchor.forbid) continue;
        if (path.length + 1 < C.minLoop) continue;
        path.push({ a, b, din, dout: d, ein, eout });
        const keep = path[0].din;
        path[0].din = OPP[d];
        const s = score(path);
        if (s.ramps >= C.minRamps && s.under >= minUnder && (!needTop || s.reachTop)) {
          found = path.map((c) => ({ ...c }));
          return true;
        }
        path[0].din = keep;
        path.pop();
        continue;
      }
      if (visited.has(na + "," + nb) || !free(na, nb) || path.length + 1 >= C.maxLoop) continue;
      visited.add(na + "," + nb);
      path.push({ a, b, din, dout: d, ein, eout });
      if (yield* dfs()) return true;
      path.pop();
      visited.delete(na + "," + nb);
    }
    return false;
  };
  yield* dfs();
  return found;
}
var PEAK_OUT = 2;
var inExt = (a, b) => a >= BOUNDS.m[0] - PEAK_OUT && a <= BOUNDS.m[1] + PEAK_OUT && b >= BOUNDS.m[2] - PEAK_OUT && b <= BOUNDS.m[3] + PEAK_OUT;
var dirTo = (dx, dz) => ALL_DIRS.find((d) => DX[d] === dx && DZ[d] === dz);
function planPeak(seed2, k, maxIdx) {
  const rnd = rng(seed2 * 4099 + 31 + k * 7);
  const side = Math.floor(rnd() * 4), mirror = rnd() < 0.5;
  const [mx0, mx1, mz0, mz1] = BOUNDS.m;
  const lo0 = side < 2 ? mz0 : mx0, hi0 = side < 2 ? mz1 : mx1;
  const off = lo0 + Math.floor(rnd() * Math.max(1, hi0 - lo0 + 1 - 6));
  const cellOf = (u, w2) => {
    const uu = mirror ? 6 - u : u;
    const ww = w2 - PEAK_OUT;
    return side === 0 ? [mx0 + ww, off + uu] : side === 1 ? [mx1 - ww, off + uu] : side === 2 ? [off + uu, mz0 + ww] : [off + uu, mz1 - ww];
  };
  const land = maxIdx, lo = maxIdx + 1, hi = maxIdx + 2;
  const T = {
    B00: [0, 0, hi],
    B01: [0, 1, hi],
    B10: [1, 0, hi],
    B11: [1, 1, hi],
    RU: [2, 1, lo],
    A30: [3, 0, lo],
    A31: [3, 1, lo],
    A40: [4, 0, lo],
    A41: [4, 1, lo],
    RD: [5, 1, land],
    LD: [6, 1, land]
  };
  const links = [
    ["B00", "B01", hi],
    ["B00", "B10", hi],
    ["B01", "B11", hi],
    ["B10", "B11", hi],
    ["B11", "RU", hi],
    ["RU", "A31", lo],
    ["A30", "A31", lo],
    ["A30", "A40", lo],
    ["A31", "A41", lo],
    ["A40", "A41", lo],
    ["A41", "RD", lo],
    ["RD", "LD", land]
  ];
  const open = /* @__PURE__ */ new Map();
  for (const key2 in T) open.set(key2, /* @__PURE__ */ new Map());
  for (const [a, b, h] of links) {
    const [ax, az] = cellOf(T[a][0], T[a][1]), [bx, bz] = cellOf(T[b][0], T[b][1]);
    open.get(a).set(dirTo(bx - ax, bz - az), h);
    open.get(b).set(dirTo(ax - bx, az - bz), h);
  }
  const tiles2 = [];
  let landing = null, landIn = 0;
  for (const key2 in T) {
    const [u, w2, lv] = T[key2];
    const [x, z] = cellOf(u, w2);
    const o = open.get(key2);
    const p = { type: "straight", r: 0, x, z, y: level(lv), order: 0, tier: CONFIG.levels.count, peak: 1 };
    if (key2 === "RU" || key2 === "RD") {
      const ds2 = [...o.keys()];
      p.type = "ramp";
      p.r = o.get(ds2[0]) > o.get(ds2[1]) ? ds2[0] : ds2[1];
      p.y = level(Math.min(...o.values()));
    } else if (key2 === "LD") {
      landing = p;
      landIn = [...o.keys()][0];
    } else {
      const tf = tileFor3(new Set(o.keys()));
      p.type = tf.t;
      p.r = tf.r;
    }
    tiles2.push(p);
  }
  const L = landing;
  const exits = [];
  for (const [u, w2] of [[6, 2], [7, 1]]) {
    const [x, z] = cellOf(u, w2);
    if (inExt(x, z)) exits.push(dirTo(x - L.x, z - L.z));
  }
  const reserveS = [["A30", "A31", "A40", "A41"], ["B00", "B01", "B10", "B11"]].map((g) => {
    const cs = g.map((n) => cellOf(T[n][0], T[n][1]));
    return Math.min(...cs.map((c) => c[0])) + "," + Math.min(...cs.map((c) => c[1]));
  });
  return { tiles: tiles2, landing: L, landIn, exits, reserveS, side, mirror, off };
}
function connectPeak(plan, all, occ, arms) {
  const PF = CONFIG.peakFirst;
  const lvOf = (y) => Math.round((y - MIN_Y) / STEP);
  const exMain = /* @__PURE__ */ new Map();
  for (const p of all) if (!p.lat && !p.kind) exMain.set(p.x + "," + p.z, p);
  const L = plan.landing, land = lvOf(L.y);
  const own = new Set(plan.tiles.map((p) => p.x + "," + p.z));
  const q2 = [];
  const seen = /* @__PURE__ */ new Set();
  for (const e of plan.exits) {
    if (has(arms, mainEdge(L.x, L.z, e), L.y, ["s", "x"])) continue;
    q2.push({ a: L.x + DX[e], b: L.z + DZ[e], din: OPP[e], ein: land, prev: null, len: 1, exit: e });
  }
  const onPath = (n, a, b) => {
    for (let c = n; c; c = c.prev) if (c.a === a && c.b === b) return true;
    return false;
  };
  let best = null;
  for (let qi = 0; qi < q2.length; qi++) {
    const n = q2[qi];
    if (best && n.len > best.n.len) break;
    const key2 = n.a + "," + n.b;
    const T = exMain.get(key2);
    if (T) {
      if (T.peak || T.type === "ramp" || lvOf(T.y) !== n.ein || baseTeamOfTile(T.x, T.z, T.y) !== 0) continue;
      const o = openingsAt(T.type, T.r);
      if (o.has(n.din) || (T.extra ?? []).includes(n.din)) continue;
      const open = new Set(o);
      open.add(n.din);
      if (!tileFor3(open)) continue;
      if (!best || n.ein > best.n.ein) best = { n, T, open };
      continue;
    }
    if (!inExt(n.a, n.b) || occ.has("m:" + key2) || own.has(key2) || n.len > PF.maxConnect) continue;
    for (const dout of ALL_DIRS) {
      if (dout === n.din) continue;
      for (const dy of dout === OPP[n.din] ? [0, -1, 1] : [0]) {
        const eout = n.ein + dy;
        if (eout < PF.minConnectLevel || eout > land) continue;
        const na = n.a + DX[dout], nb = n.b + DZ[dout];
        if (own.has(na + "," + nb) || onPath(n, na, nb)) continue;
        if (has(arms, mainEdge(n.a, n.b, dout), level(eout))) continue;
        const sk = na + "," + nb + "," + dout + "," + eout;
        if (seen.has(sk)) continue;
        seen.add(sk);
        q2.push({ a: na, b: nb, din: OPP[dout], ein: eout, prev: n, len: n.len + 1, exit: n.exit });
      }
    }
  }
  if (!best) return null;
  const chain = [];
  for (let c = best.n.prev; c; c = c.prev) chain.unshift(c);
  const path = [];
  chain.forEach((c, i) => {
    const nx = i + 1 < chain.length ? chain[i + 1] : best.n;
    const dout = OPP[nx.din], ein = c.ein, eout = nx.ein;
    const p = { type: "straight", r: 0, x: c.a, z: c.b, y: level(Math.min(ein, eout)), order: 0, tier: CONFIG.levels.count, peak: 1 };
    if (ein === eout) {
      const tf = tileFor3(/* @__PURE__ */ new Set([c.din, dout]));
      p.type = tf.t;
      p.r = tf.r;
    } else {
      p.type = "ramp";
      p.r = eout > ein ? dout : c.din;
    }
    path.push(p);
  });
  return { path, exit: best.n.exit, target: best.T, targetOpen: best.open, level: best.n.ein };
}
function* buildStack(mainIn, seed2, k) {
  const C = CONFIG.shift, LV = CONFIG.levels;
  const stats = { ok: false, reason: "", tiersBuilt: 1, tiers: [], shifted: 0, ramps: 0, under: 0, transA: 0, transAMirror: 0, transB: 0, loopsTried: 0, expansions: 0 };
  const main = mainIn.map((p) => ({ ...p, tier: 0 }));
  stats.tiers.push({ tier: 0, lattice: "main", tiles: main.length, ramps: main.filter((p) => p.type === "ramp").length, loops: 0, transA: 0, transAMirror: 0, transB: 0, topLevel: Math.max(...main.map((p) => Math.round((p.y - MIN_Y) / STEP) + (p.type === "ramp" ? 1 : 0))) });
  const tierCount = C.enabled ? Math.max(1, LV.count) : 1;
  if (tierCount < 2 || GRID_W + 2 * RING < 3) {
    stats.reason = C.enabled ? "one tier" : "off";
    stats.ok = !C.enabled || tierCount < 2;
    return { tiles: main, main, stats };
  }
  const rnd = rng(seed2 * 7919 + 17 + k * 1013);
  fixedPeakC = null;
  const all = [...main];
  const occ = /* @__PURE__ */ new Set();
  const arms = /* @__PURE__ */ new Map();
  const addTile = (p) => {
    const l = p.lat ? "s" : "m";
    occ.add(l + ":" + p.x + "," + p.z);
    if (p.kind) return;
    for (const d of openingsAt(p.type, p.r)) addE(arms, edgeKey(l, p.x, p.z, d), { h: edgeY2(p, d), lat: l });
  };
  for (const p of main) addTile(p);
  let order = main.reduce((m, p) => Math.max(m, p.order + 1), 0);
  const budget = { n: C.searchBudget * (tierCount - 1) };
  const MAXIDX = Math.floor((LV.maxHeight - CONFIG.levelYOffset - MIN_Y) / STEP) - 1;
  let base = 0, prevTop = stats.tiers[0].topLevel;
  function findAnchors(l, lv) {
    const out = [];
    const inLv = (y) => lv.some((v) => Math.abs(v - y) < 0.01);
    const freeS = (k2) => {
      const [a, b] = k2.split(",").map(Number);
      return inB("s", a, b) && !occ.has("s:" + k2);
    };
    const exMain = /* @__PURE__ */ new Map(), exShift = /* @__PURE__ */ new Map();
    for (const p of all) if (!p.kind) (p.lat ? exShift : exMain).set(p.x + "," + p.z, p);
    const [mx0, mx1, mz0, mz1] = BOUNDS.m;
    for (let i = mx0; i <= mx1; i++) for (let j = mz0; j <= mz1; j++) {
      if (occ.has("m:" + i + "," + j)) continue;
      for (const s of ALL_DIRS) {
        const f = OPP[s], ni = i + DX[s], nj = j + DZ[s];
        const pRed = mainEdge(i, j, s), pPrime = mainEdge(i, j, f);
        const corner = (sd) => {
          const ox = DX[f] + DX[sd], oz = DZ[f] + DZ[sd];
          return i + (ox > 0 ? 0 : -1) + "," + (j + (oz > 0 ? 0 : -1));
        };
        const right = rotDir(f, 1), left = rotDir(f, 3);
        if (l === "s") {
          const n = exMain.get(ni + "," + nj);
          if (!n || n.type === "ramp" || baseTeamOfTile(n.x, n.z, n.y) !== 0 || !inLv(n.y) || has(arms, pRed, n.y)) continue;
          const o = openingsAt(n.type, n.r);
          o.add(OPP[s]);
          if (!tileFor3(o)) continue;
          const h = r32(n.y), R = corner(right), L = corner(left);
          const [ra, rb] = R.split(",").map(Number);
          if (freeS(R) && freeS(L) && !has(arms, pPrime, h)) out.push({ a: ra, b: rb, h, d0: left, secondFlat: true });
          for (const [T, side] of [[R, left], [L, right]]) {
            if (!freeS(T) || has(arms, pPrime, h)) continue;
            const [ta, tb] = T.split(",").map(Number);
            out.push({ a: ta, b: tb, h, forbid: side });
          }
        } else {
          if (!inB("m", ni, nj) || occ.has("m:" + ni + "," + nj)) continue;
          const R = exShift.get(corner(right)), L = exShift.get(corner(left));
          for (const h of lv) {
            if (has(arms, pRed, h)) continue;
            const flatAt = (p) => !!p && p.type !== "ramp" && Math.abs(p.y - h) < 0.01;
            const okB = flatAt(R) && flatAt(L) && openingsAt(R.type, R.r).has(left) && openingsAt(L.type, L.r).has(right) && !has(arms, pPrime, h, ["m", "x"]);
            const closed = (p, sd) => flatAt(p) && !openingsAt(p.type, p.r).has(sd) && !(p.extra ?? []).includes(sd);
            const okA = !has(arms, pPrime, h) && (closed(R, left) || closed(L, right));
            if (okB || okA) out.push({ a: ni, b: nj, h, forbid: OPP[s], avoid: i + "," + j });
          }
        }
      }
    }
    return out;
  }
  for (let tier = 1; tier < tierCount; tier++) {
    const l = tier % 2 ? "s" : "m";
    const PK = CONFIG.peak;
    peakC = null;
    peakR = Infinity;
    if (PK.enabled && tier >= PK.fromTier) {
      if (!fixedPeakC) fixedPeakC = denseCentre(all);
      peakC = fixedPeakC;
      peakR = (PK.radiusCells[Math.min(tier - PK.fromTier, PK.radiusCells.length - 1)] ?? 99) * CELL;
    }
    const rise = LV.minRise + Math.floor(rnd() * (LV.maxRise - LV.minRise + 1));
    base = Math.max(0, Math.min(base + rise, prevTop, MAXIDX - LV.span));
    const lv = [];
    for (let k2 = base; k2 <= base + LV.span; k2++) lv.push(level(k2));
    const ts = { tier, lattice: l === "s" ? "shifted" : "main", tiles: 0, ramps: 0, loops: 0, transA: 0, transAMirror: 0, transB: 0, topLevel: 0 };
    const tierBudget = { n: Math.min(budget.n, C.searchBudget) };
    const minUnder = tier === 1 ? C.minUnder : LV.minUnder;
    let anchors = [];
    const capR = peakR;
    for (let pass = 0; pass < 3; pass++) {
      if (pass > 0) {
        if (ts.loops || peakR === Infinity || tierBudget.n <= 0) break;
        peakR = pass === 1 ? capR * PK.relaxFactor : Infinity;
        if (pass === 1 && PK.relaxFactor <= 1) continue;
        anchors = [];
      }
      for (let attempt = 0; attempt < C.loopAttempts && tierBudget.n > 0 && ts.loops < LV.loopsPerTier; attempt++) {
        if (!anchors.length) {
          anchors = findAnchors(l, lv);
          if (peakR !== Infinity && anchors.some((q2) => inPeak(l, q2.a, q2.b))) anchors = anchors.filter((q2) => inPeak(l, q2.a, q2.b));
          anchors = shuffle2(anchors, rnd);
          if (!anchors.length) break;
        }
        const anchor = anchors.pop();
        stats.loopsTried++;
        const ab = { n: Math.min(tierBudget.n, C.attemptBudget) };
        const before = ab.n;
        const loop = yield* findLoop(l, occ, arms, lv, rnd, ab, minUnder, LV.requireTop && ts.loops === 0, anchor);
        yield;
        tierBudget.n -= before - Math.max(0, ab.n);
        if (!loop) continue;
        ts.found = (ts.found ?? 0) + 1;
        const loopView = /* @__PURE__ */ new Map();
        for (const c of loop) loopView.set(c.a + "," + c.b, { flat: c.ein === c.eout, y: Math.min(c.ein, c.eout), open: /* @__PURE__ */ new Set([c.din, c.dout]), base: false, cell: c });
        const exView = /* @__PURE__ */ new Map();
        for (const p of all) {
          if (p.kind || (l === "m" ? !p.lat : !!p.lat)) continue;
          exView.set(p.x + "," + p.z, { flat: p.type !== "ramp", y: p.y, open: /* @__PURE__ */ new Set([...openingsAt(p.type, p.r), ...p.extra ?? []]), base: !p.lat && baseTeamOfTile(p.x, p.z, p.y) !== 0, ref: p });
        }
        const mainView = l === "m" ? loopView : exView;
        const shiftView = l === "s" ? loopView : exView;
        const loopArms = /* @__PURE__ */ new Map();
        for (const [k2, v] of arms) loopArms.set(k2, [...v]);
        for (const c of loop) {
          addE(loopArms, edgeKey(l, c.a, c.b, c.din), { h: c.ein, lat: l });
          addE(loopArms, edgeKey(l, c.a, c.b, c.dout), { h: c.eout, lat: l });
        }
        const loopCells = new Set(loop.map((c) => c.a + "," + c.b));
        let spots = [];
        const [mx0, mx1, mz0, mz1] = BOUNDS.m;
        for (let i = mx0; i <= mx1; i++) for (let j = mz0; j <= mz1; j++) {
          if (occ.has("m:" + i + "," + j) || l === "m" && loopCells.has(i + "," + j)) continue;
          for (const s of ALL_DIRS) {
            const n = mainView.get(i + DX[s] + "," + (j + DZ[s]));
            if (!n || !n.flat || n.base) continue;
            const h = r32(n.y);
            const nOpen = new Set(n.open);
            nOpen.add(OPP[s]);
            if (!tileFor3(nOpen)) continue;
            const pRed = mainEdge(i, j, s);
            if (has(loopArms, pRed, h)) continue;
            const f = OPP[s];
            const pPrime = mainEdge(i, j, f);
            const corner = (sd) => {
              const ox = DX[f] + DX[sd], oz = DZ[f] + DZ[sd];
              return i + (ox > 0 ? 0 : -1) + "," + (j + (oz > 0 ? 0 : -1));
            };
            const right = rotDir(f, 1), left = rotDir(f, 3);
            const R = shiftView.get(corner(right)), L = shiftView.get(corner(left));
            if (R && L && R.flat && L.flat && Math.abs(R.y - h) < 0.01 && Math.abs(L.y - h) < 0.01 && R.open.has(left) && L.open.has(right) && !has(loopArms, pPrime, h, ["m", "x"]))
              spots.push({ kind: "transition-b", mirror: false, i, j, s, h, n, pPrime, pRed });
            for (const [T, sideDir, mirror] of [[R, left, false], [L, right, true]]) {
              if (!T || !T.flat || Math.abs(T.y - h) > 0.01 || T.open.has(sideDir) || has(loopArms, pPrime, h)) continue;
              spots.push({ kind: "transition-a", mirror, i, j, s, h, n, target: T, side: sideDir, pPrime, pRed });
            }
          }
        }
        if (!spots.length) {
          ts.noSpot = (ts.noSpot ?? 0) + 1;
          continue;
        }
        shuffle2(spots, rnd);
        if (peakR !== Infinity) spots = [...spots.filter((sp) => inPeak("m", sp.i, sp.j, PK.transitionSlack * CELL)), ...spots.filter((sp) => !inPeak("m", sp.i, sp.j, PK.transitionSlack * CELL))];
        const chosen = [];
        const usedCell = /* @__PURE__ */ new Set(), usedSide = /* @__PURE__ */ new Set(), usedP = /* @__PURE__ */ new Set();
        const extraOpen = /* @__PURE__ */ new Map();
        const kindKey = (s) => s.kind + (s.mirror ? "-m" : "");
        const ok = (sp) => {
          if (chosen.indexOf(sp) >= 0 || usedCell.has(sp.i + "," + sp.j) || usedP.has(sp.pPrime) || usedP.has(sp.pRed)) return false;
          for (const c of chosen) if (Math.abs(c.i - sp.i) + Math.abs(c.j - sp.j) <= 1) return false;
          if (sp.target && (usedSide.has(sp.target) && [...usedSide].indexOf(sp.target) >= 0) && chosen.some((c) => c.target === sp.target && c.side === sp.side)) return false;
          const set = new Set(extraOpen.get(sp.n) ?? sp.n.open);
          set.add(OPP[sp.s]);
          return tileFor3(set) !== null;
        };
        while (chosen.length < C.maxTransitions) {
          const have = new Set(chosen.map(kindKey));
          const pick = spots.find((sp) => !have.has(kindKey(sp)) && ok(sp)) ?? spots.find(ok);
          if (!pick) break;
          chosen.push(pick);
          usedCell.add(pick.i + "," + pick.j);
          usedP.add(pick.pPrime);
          usedP.add(pick.pRed);
          if (pick.target) usedSide.add(pick.target);
          const set = extraOpen.get(pick.n) ?? new Set(pick.n.open);
          set.add(OPP[pick.s]);
          extraOpen.set(pick.n, set);
        }
        if (chosen.length < C.minTransitions) {
          ts.noPick = (ts.noPick ?? 0) + 1;
          continue;
        }
        const placedOf = /* @__PURE__ */ new Map();
        for (const c of loop) {
          let p;
          if (c.ein === c.eout) {
            const tf = tileFor3(/* @__PURE__ */ new Set([c.din, c.dout]));
            p = { type: tf.t, r: tf.r, x: c.a, z: c.b, y: c.ein, order: order++, tier };
          } else {
            const high = c.eout > c.ein ? c.dout : c.din;
            p = { type: "ramp", r: high, x: c.a, z: c.b, y: Math.min(c.ein, c.eout), order: order++, tier };
            ts.ramps++;
          }
          if (l === "s") p.lat = 1;
          placedOf.set(c, p);
          if ((arms.get(edgeKey(l, c.a, c.b, c.dout)) ?? []).length) stats.under++;
          ts.topLevel = Math.max(ts.topLevel, Math.round((Math.max(c.ein, c.eout) - MIN_Y) / STEP));
        }
        for (const [v, set] of extraOpen) {
          const p = v.ref ?? placedOf.get(v.cell);
          if (p.type === "ramp") continue;
          const tf = tileFor3(set);
          p.type = tf.t;
          p.r = tf.r;
        }
        for (const p of placedOf.values()) {
          all.push(p);
          addTile(p);
        }
        for (const v of extraOpen.keys()) if (v.ref) addTile(v.ref);
        for (const sp of chosen) {
          if (sp.target) {
            const T = sp.target.ref ?? placedOf.get(sp.target.cell);
            T.extra = [...T.extra ?? [], sp.side];
          }
          const key2 = sp.kind === "transition-a" && sp.mirror ? "transition-a-mirror" : sp.kind;
          const tp = { type: "straight", r: (sp.s - S + 4) % 4, x: sp.i, z: sp.j, y: sp.h, order: order++, kind: sp.kind, mirror: sp.mirror, model: SHIFT_MODELS[key2], tier };
          all.push(tp);
          addTile(tp);
          addE(arms, sp.pRed, { h: sp.h, lat: "m" });
          if (sp.kind === "transition-a") addE(arms, sp.pPrime, { h: sp.h, lat: "x" });
          if (sp.kind === "transition-b") ts.transB++;
          else if (sp.mirror) ts.transAMirror++;
          else ts.transA++;
        }
        ts.loops++;
        ts.tiles += loop.length;
      }
    }
    budget.n -= Math.min(budget.n, C.searchBudget) - Math.max(0, tierBudget.n);
    if (!ts.loops) {
      stats.reason = "tier " + tier + " (" + ts.lattice + ") found no loop with a transition spot (loops found " + (ts.found ?? 0) + ", no spot " + (ts.noSpot ?? 0) + ", budget left " + tierBudget.n + ")";
      break;
    }
    stats.tiers.push(ts);
    stats.tiersBuilt = tier + 1;
    prevTop = ts.topLevel;
    if (l === "s") stats.shifted += ts.tiles;
    stats.ramps += ts.ramps;
    stats.transA += ts.transA;
    stats.transAMirror += ts.transAMirror;
    stats.transB += ts.transB;
  }
  let plan = null, con = null;
  if (CONFIG.peakFirst.enabled && stats.tiersBuilt >= 2) for (let t = 0; t < CONFIG.peakFirst.tries && !con; t++) {
    plan = planPeak(seed2, k * 1e3 + t, MAXIDX);
    con = connectPeak(plan, all, occ, arms);
  }
  if (plan) {
    stats.peak = {
      ok: !!con,
      note: con ? "" : "no walkway from the Layer 1 landing to Layer 2",
      side: plan.side,
      mirror: plan.mirror,
      off: plan.off,
      tiles: plan.tiles.length + (con ? con.path.length : 0),
      connectLen: con ? con.path.length : -1,
      connectLevel: con ? con.level : -1
    };
    if (con) {
      const tf = tileFor3(/* @__PURE__ */ new Set([plan.landIn, con.exit]));
      plan.landing.type = tf.t;
      plan.landing.r = tf.r;
      const tt = tileFor3(con.targetOpen);
      con.target.type = tt.t;
      con.target.r = tt.r;
      for (const p of [...plan.tiles, ...con.path]) {
        p.order = order++;
        all.push(p);
        addTile(p);
      }
      addTile(con.target);
    }
  }
  stats.expansions = C.searchBudget * (tierCount - 1) - Math.max(0, budget.n);
  stats.ok = stats.tiersBuilt >= 2;
  if (stats.ok && stats.tiersBuilt === tierCount) stats.reason = "";
  return { tiles: all, main: all.filter((p) => !p.lat && !p.kind && (p.tier ?? 0) === 0), stats };
}
function* tierSteps(main, seed2) {
  let best = null;
  const want = CONFIG.shift.enabled ? Math.max(1, CONFIG.levels.count) : 1;
  const PF = CONFIG.peakFirst;
  const good = (r) => !PF.enabled || !!r.stats.peak?.ok;
  const tries = Math.max(1, CONFIG.levels.restarts);
  for (let k = 0; k < tries; k++) {
    const r = yield* buildStack(main, seed2, k);
    if (!best || good(r) && !good(best) || good(r) === good(best) && (r.stats.tiersBuilt > best.stats.tiersBuilt || r.stats.tiersBuilt === best.stats.tiersBuilt && r.tiles.length > best.tiles.length)) best = r;
    if (best.stats.tiersBuilt >= want && good(best)) break;
    yield;
  }
  return best;
}
function addShiftedLayer(main, seed2) {
  const it = tierSteps(main, seed2);
  let r = it.next();
  while (!r.done) r = it.next();
  return stampResult(r.value, seed2);
}
function stampResult(res2, seed2) {
  if (!CONFIG.peakStamp.enabled) return res2;
  const tiles2 = stampPeak(res2.tiles, seed2);
  return { ...res2, tiles: tiles2, main: tiles2.filter((p) => !p.lat && !p.kind && (p.tier ?? 0) === 0) };
}

// src/level/waterLevel.ts
var DECK_TOP = 0.25 * TILE_SCALE;
var lvlOf = (p) => Math.round((p.y - MIN_Y) / STEP);
var topLvlOf = (p) => lvlOf(p) + (p.type === "ramp" && !p.kind ? 1 : 0);
var deckTopY = (level2) => MIN_Y + level2 * STEP + DECK_TOP;
function layerWaterLevel(tiles2) {
  const lowestTop = tiles2.length ? Math.min(...tiles2.map((p) => p.y)) + DECK_TOP : MIN_Y + DECK_TOP;
  const gap = lowestTop - CONFIG.water.y;
  if (!CONFIG.water.followLayer3 || !tiles2.length) return { y: CONFIG.water.y - CONFIG.water.extraDrop, gap, deck: -1, note: "fixed height (CONFIG.water.followLayer3 = false)" };
  const top = topDeckLevel(tiles2);
  const off = Math.max(0, Math.round(tiles2.some((p) => p.peak) && CONFIG.peakFirst.enabled ? CONFIG.peakFirst.waterUnderDeck : CONFIG.water.underDeck));
  const want = top - off;
  const present = /* @__PURE__ */ new Set();
  for (const p of tiles2) {
    present.add(lvlOf(p));
    present.add(topLvlOf(p));
  }
  let deck = want, note = "under deck L" + want + " (top L" + top + " - " + off + ")";
  if (!present.has(want)) {
    const band = CONFIG.voids.levelBands.find((b) => off >= Math.min(b[0], b[1]) && off <= Math.max(b[0], b[1])) ?? [off, off];
    const lo = top - Math.max(band[0], band[1]);
    const below = [...present].filter((l) => l >= lo && l < want).sort((a, b) => b - a);
    if (below.length) {
      deck = below[0];
      note = "no deck L" + want + ": next deck down in its layer band, L" + deck;
    } else note = "no deck L" + want + " (none below it in its layer band either): deck height of L" + want;
  }
  return { y: deckTopY(deck) - gap - CONFIG.water.extraDrop, gap, deck, note };
}

// src/client/water.ts
var import_ecs = __toESM(require_dcl_stub_target());

// node_modules/@dcl/ecs-math/dist/types.js
var ToGammaSpace = 1 / 2.2;
var ToLinearSpace = 2.2;
var Epsilon = 1e-6;
var DEG2RAD = Math.PI / 180;
var RAD2DEG = 360 / (Math.PI * 2);

// node_modules/@dcl/ecs-math/dist/Scalar.js
var Scalar;
(function(Scalar2) {
  Scalar2.TwoPi = Math.PI * 2;
  function withinEpsilon(a, b, epsilon = 1401298e-51) {
    const num = a - b;
    return -epsilon <= num && num <= epsilon;
  }
  Scalar2.withinEpsilon = withinEpsilon;
  function toHex(i) {
    const str = i.toString(16);
    if (i <= 15) {
      return ("0" + str).toUpperCase();
    }
    return str.toUpperCase();
  }
  Scalar2.toHex = toHex;
  function sign(value) {
    const _value = +value;
    if (_value === 0 || isNaN(_value)) {
      return _value;
    }
    return _value > 0 ? 1 : -1;
  }
  Scalar2.sign = sign;
  function clamp(value, min = 0, max = 1) {
    return Math.min(max, Math.max(min, value));
  }
  Scalar2.clamp = clamp;
  function log2(value) {
    return Math.log(value) * Math.LOG2E;
  }
  Scalar2.log2 = log2;
  function repeat(value, length2) {
    return value - Math.floor(value / length2) * length2;
  }
  Scalar2.repeat = repeat;
  function normalize(value, min, max) {
    return (value - min) / (max - min);
  }
  Scalar2.normalize = normalize;
  function denormalize(normalized, min, max) {
    return normalized * (max - min) + min;
  }
  Scalar2.denormalize = denormalize;
  function deltaAngle(current, target) {
    let num = repeat(target - current, 360);
    if (num > 180) {
      num -= 360;
    }
    return num;
  }
  Scalar2.deltaAngle = deltaAngle;
  function pingPong(tx, length2) {
    const t = repeat(tx, length2 * 2);
    return length2 - Math.abs(t - length2);
  }
  Scalar2.pingPong = pingPong;
  function smoothStep(from, to, tx) {
    let t = clamp(tx);
    t = -2 * t * t * t + 3 * t * t;
    return to * t + from * (1 - t);
  }
  Scalar2.smoothStep = smoothStep;
  function moveTowards(current, target, maxDelta) {
    let result = 0;
    if (Math.abs(target - current) <= maxDelta) {
      result = target;
    } else {
      result = current + sign(target - current) * maxDelta;
    }
    return result;
  }
  Scalar2.moveTowards = moveTowards;
  function moveTowardsAngle(current, target, maxDelta) {
    const num = deltaAngle(current, target);
    let result = 0;
    if (-maxDelta < num && num < maxDelta) {
      result = target;
    } else {
      result = moveTowards(current, current + num, maxDelta);
    }
    return result;
  }
  Scalar2.moveTowardsAngle = moveTowardsAngle;
  function lerp(start2, end, amount) {
    return start2 + (end - start2) * amount;
  }
  Scalar2.lerp = lerp;
  function lerpAngle(start2, end, amount) {
    let num = repeat(end - start2, 360);
    if (num > 180) {
      num -= 360;
    }
    return start2 + num * clamp(amount);
  }
  Scalar2.lerpAngle = lerpAngle;
  function inverseLerp(a, b, value) {
    let result = 0;
    if (a !== b) {
      result = clamp((value - a) / (b - a));
    } else {
      result = 0;
    }
    return result;
  }
  Scalar2.inverseLerp = inverseLerp;
  function hermite(value1, tangent1, value2, tangent2, amount) {
    const squared = amount * amount;
    const cubed = amount * squared;
    const part1 = 2 * cubed - 3 * squared + 1;
    const part2 = -2 * cubed + 3 * squared;
    const part3 = cubed - 2 * squared + amount;
    const part4 = cubed - squared;
    return value1 * part1 + value2 * part2 + tangent1 * part3 + tangent2 * part4;
  }
  Scalar2.hermite = hermite;
  function randomRange(min, max) {
    if (min === max) {
      return min;
    }
    return Math.random() * (max - min) + min;
  }
  Scalar2.randomRange = randomRange;
  function rangeToPercent(num, min, max) {
    return (num - min) / (max - min);
  }
  Scalar2.rangeToPercent = rangeToPercent;
  function percentToRange(percent, min, max) {
    return (max - min) * percent + min;
  }
  Scalar2.percentToRange = percentToRange;
  function normalizeRadians(angle) {
    return angle - Scalar2.TwoPi * Math.floor((angle + Math.PI) / Scalar2.TwoPi);
  }
  Scalar2.normalizeRadians = normalizeRadians;
})(Scalar || (Scalar = {}));

// node_modules/@dcl/ecs-math/dist/Vector3.js
var Vector3;
(function(Vector34) {
  function isNonUniform(vector) {
    const absX = Math.abs(vector.x);
    const absY = Math.abs(vector.y);
    if (absX !== absY) {
      return true;
    }
    const absZ = Math.abs(vector.z);
    if (absX !== absZ) {
      return true;
    }
    return false;
  }
  Vector34.isNonUniform = isNonUniform;
  function create(x = 0, y = 0, z = 0) {
    return { x, y, z };
  }
  Vector34.create = create;
  function add2(vector1, vector2) {
    return {
      x: vector1.x + vector2.x,
      y: vector1.y + vector2.y,
      z: vector1.z + vector2.z
    };
  }
  Vector34.add = add2;
  function addToRef(vectorA, vectorB, result) {
    result.x = vectorA.x + vectorB.x;
    result.y = vectorA.y + vectorB.y;
    result.z = vectorA.z + vectorB.z;
  }
  Vector34.addToRef = addToRef;
  function subtract2(vector1, vector2) {
    return {
      x: vector1.x - vector2.x,
      y: vector1.y - vector2.y,
      z: vector1.z - vector2.z
    };
  }
  Vector34.subtract = subtract2;
  function subtractToRef(vectorA, vectorB, result) {
    result.x = vectorA.x - vectorB.x;
    result.y = vectorA.y - vectorB.y;
    result.z = vectorA.z - vectorB.z;
  }
  Vector34.subtractToRef = subtractToRef;
  function subtractFromFloatsToRef(vector1, x, y, z, result) {
    result.x = vector1.x - x;
    result.y = vector1.y - y;
    result.z = vector1.z - z;
  }
  Vector34.subtractFromFloatsToRef = subtractFromFloatsToRef;
  function negate2(value) {
    return { x: -value.x, y: -value.y, z: -value.z };
  }
  Vector34.negate = negate2;
  function copyFrom(source, dest) {
    dest.x = source.x;
    dest.y = source.y;
    dest.z = source.z;
  }
  Vector34.copyFrom = copyFrom;
  function copyFromFloats(x, y, z, dest) {
    dest.x = x;
    dest.y = y;
    dest.z = z;
  }
  Vector34.copyFromFloats = copyFromFloats;
  function clone(source) {
    return create(source.x, source.y, source.z);
  }
  Vector34.clone = clone;
  function getClipFactor(vector0, vector1, axis, size) {
    const d0 = dot(vector0, axis) - size;
    const d1 = dot(vector1, axis) - size;
    const s = d0 / (d0 - d1);
    return s;
  }
  Vector34.getClipFactor = getClipFactor;
  function getAngleBetweenVectors(vector0, vector1, normal) {
    const v0 = normalize(vector0);
    const v1 = normalize(vector1);
    const v0v1dot = dot(v0, v1);
    const n = create();
    crossToRef(v0, v1, n);
    if (dot(n, normal) > 0) {
      return Math.acos(v0v1dot);
    }
    return -Math.acos(v0v1dot);
  }
  Vector34.getAngleBetweenVectors = getAngleBetweenVectors;
  function fromArray(array, offset = 0) {
    return create(array[offset], array[offset + 1], array[offset + 2]);
  }
  Vector34.fromArray = fromArray;
  function fromFloatArray(array, offset) {
    return fromArray(array, offset);
  }
  Vector34.fromFloatArray = fromFloatArray;
  function fromArrayToRef(array, offset, result) {
    result.x = array[offset];
    result.y = array[offset + 1];
    result.z = array[offset + 2];
  }
  Vector34.fromArrayToRef = fromArrayToRef;
  function fromFloatArrayToRef(array, offset, result) {
    return fromArrayToRef(array, offset, result);
  }
  Vector34.fromFloatArrayToRef = fromFloatArrayToRef;
  function length2(vector) {
    return Math.sqrt(vector.x * vector.x + vector.y * vector.y + vector.z * vector.z);
  }
  Vector34.length = length2;
  function lengthSquared(vector) {
    return vector.x * vector.x + vector.y * vector.y + vector.z * vector.z;
  }
  Vector34.lengthSquared = lengthSquared;
  function scaleToRef(vector, scale2, result) {
    result.x = vector.x * scale2;
    result.y = vector.y * scale2;
    result.z = vector.z * scale2;
  }
  Vector34.scaleToRef = scaleToRef;
  function scale(vector, scale2) {
    return create(vector.x * scale2, vector.y * scale2, vector.z * scale2);
  }
  Vector34.scale = scale;
  function normalizeFromLength(vector, len) {
    const result = create(0, 0, 0);
    normalizeFromLengthToRef(vector, len, result);
    return result;
  }
  Vector34.normalizeFromLength = normalizeFromLength;
  function normalizeFromLengthToRef(vector, len, result) {
    if (len === 0 || len === 1) {
      copyFrom(vector, result);
      return;
    }
    scaleToRef(vector, 1 / len, result);
  }
  Vector34.normalizeFromLengthToRef = normalizeFromLengthToRef;
  function normalize(vector) {
    return normalizeFromLength(vector, length2(vector));
  }
  Vector34.normalize = normalize;
  function normalizeToRef(vector, result) {
    normalizeFromLengthToRef(vector, length2(vector), result);
  }
  Vector34.normalizeToRef = normalizeToRef;
  function dot(left, right) {
    return left.x * right.x + left.y * right.y + left.z * right.z;
  }
  Vector34.dot = dot;
  function applyMatrix4(vector, matrix) {
    const result = clone(vector);
    applyMatrix4ToRef(vector, matrix, result);
    return result;
  }
  Vector34.applyMatrix4 = applyMatrix4;
  function applyMatrix4ToRef(vector, matrix, result) {
    const { x, y, z } = vector;
    const m = matrix._m;
    const w2 = 1 / (m[3] * x + m[7] * y + m[11] * z + m[15]);
    result.x = (m[0] * x + m[4] * y + m[8] * z + m[12]) * w2;
    result.y = (m[1] * x + m[5] * y + m[9] * z + m[13]) * w2;
    result.z = (m[2] * x + m[6] * y + m[10] * z + m[14]) * w2;
  }
  Vector34.applyMatrix4ToRef = applyMatrix4ToRef;
  function rotate(vector, q2) {
    const result = create();
    rotateToRef(vector, q2, result);
    return result;
  }
  Vector34.rotate = rotate;
  function rotateToRef(vector, q2, result) {
    const { x, y, z } = vector;
    const { x: qx, y: qy, z: qz, w: qw } = q2;
    const ix = qw * x + qy * z - qz * y;
    const iy = qw * y + qz * x - qx * z;
    const iz = qw * z + qx * y - qy * x;
    const iw = -qx * x - qy * y - qz * z;
    result.x = ix * qw + iw * -qx + iy * -qz - iz * -qy;
    result.y = iy * qw + iw * -qy + iz * -qx - ix * -qz;
    result.z = iz * qw + iw * -qz + ix * -qy - iy * -qx;
  }
  Vector34.rotateToRef = rotateToRef;
  function lerp(start2, end, amount) {
    const result = create(0, 0, 0);
    lerpToRef(start2, end, amount, result);
    return result;
  }
  Vector34.lerp = lerp;
  function lerpToRef(start2, end, amount, result) {
    result.x = start2.x + (end.x - start2.x) * amount;
    result.y = start2.y + (end.y - start2.y) * amount;
    result.z = start2.z + (end.z - start2.z) * amount;
  }
  Vector34.lerpToRef = lerpToRef;
  function cross(left, right) {
    const result = Zero();
    crossToRef(left, right, result);
    return result;
  }
  Vector34.cross = cross;
  function crossToRef(left, right, result) {
    result.x = left.y * right.z - left.z * right.y;
    result.y = left.z * right.x - left.x * right.z;
    result.z = left.x * right.y - left.y * right.x;
  }
  Vector34.crossToRef = crossToRef;
  function transformCoordinates(vector, transformation) {
    const result = Zero();
    transformCoordinatesToRef(vector, transformation, result);
    return result;
  }
  Vector34.transformCoordinates = transformCoordinates;
  function transformCoordinatesToRef(vector, transformation, result) {
    return transformCoordinatesFromFloatsToRef(vector.x, vector.y, vector.z, transformation, result);
  }
  Vector34.transformCoordinatesToRef = transformCoordinatesToRef;
  function transformCoordinatesFromFloatsToRef(x, y, z, transformation, result) {
    const m = transformation._m;
    const rx = x * m[0] + y * m[4] + z * m[8] + m[12];
    const ry = x * m[1] + y * m[5] + z * m[9] + m[13];
    const rz = x * m[2] + y * m[6] + z * m[10] + m[14];
    const rw = 1 / (x * m[3] + y * m[7] + z * m[11] + m[15]);
    result.x = rx * rw;
    result.y = ry * rw;
    result.z = rz * rw;
  }
  Vector34.transformCoordinatesFromFloatsToRef = transformCoordinatesFromFloatsToRef;
  function transformNormal(vector, transformation) {
    const result = Zero();
    transformNormalToRef(vector, transformation, result);
    return result;
  }
  Vector34.transformNormal = transformNormal;
  function transformNormalToRef(vector, transformation, result) {
    transformNormalFromFloatsToRef(vector.x, vector.y, vector.z, transformation, result);
  }
  Vector34.transformNormalToRef = transformNormalToRef;
  function transformNormalFromFloatsToRef(x, y, z, transformation, result) {
    const m = transformation._m;
    result.x = x * m[0] + y * m[4] + z * m[8];
    result.y = x * m[1] + y * m[5] + z * m[9];
    result.z = x * m[2] + y * m[6] + z * m[10];
  }
  Vector34.transformNormalFromFloatsToRef = transformNormalFromFloatsToRef;
  function catmullRom(value1, value2, value3, value4, amount) {
    const squared = amount * amount;
    const cubed = amount * squared;
    const x = 0.5 * (2 * value2.x + (-value1.x + value3.x) * amount + (2 * value1.x - 5 * value2.x + 4 * value3.x - value4.x) * squared + (-value1.x + 3 * value2.x - 3 * value3.x + value4.x) * cubed);
    const y = 0.5 * (2 * value2.y + (-value1.y + value3.y) * amount + (2 * value1.y - 5 * value2.y + 4 * value3.y - value4.y) * squared + (-value1.y + 3 * value2.y - 3 * value3.y + value4.y) * cubed);
    const z = 0.5 * (2 * value2.z + (-value1.z + value3.z) * amount + (2 * value1.z - 5 * value2.z + 4 * value3.z - value4.z) * squared + (-value1.z + 3 * value2.z - 3 * value3.z + value4.z) * cubed);
    return create(x, y, z);
  }
  Vector34.catmullRom = catmullRom;
  function clamp(value, min, max) {
    const v = create();
    clampToRef(value, min, max, v);
    return v;
  }
  Vector34.clamp = clamp;
  function clampToRef(value, min, max, result) {
    let x = value.x;
    x = x > max.x ? max.x : x;
    x = x < min.x ? min.x : x;
    let y = value.y;
    y = y > max.y ? max.y : y;
    y = y < min.y ? min.y : y;
    let z = value.z;
    z = z > max.z ? max.z : z;
    z = z < min.z ? min.z : z;
    copyFromFloats(x, y, z, result);
  }
  Vector34.clampToRef = clampToRef;
  function hermite(value1, tangent1, value2, tangent2, amount) {
    const squared = amount * amount;
    const cubed = amount * squared;
    const part1 = 2 * cubed - 3 * squared + 1;
    const part2 = -2 * cubed + 3 * squared;
    const part3 = cubed - 2 * squared + amount;
    const part4 = cubed - squared;
    const x = value1.x * part1 + value2.x * part2 + tangent1.x * part3 + tangent2.x * part4;
    const y = value1.y * part1 + value2.y * part2 + tangent1.y * part3 + tangent2.y * part4;
    const z = value1.z * part1 + value2.z * part2 + tangent1.z * part3 + tangent2.z * part4;
    return create(x, y, z);
  }
  Vector34.hermite = hermite;
  function minimize(left, right) {
    const min = create();
    minimizeInPlaceFromFloatsToRef(right, left.x, left.y, left.z, min);
    return min;
  }
  Vector34.minimize = minimize;
  function maximize(left, right) {
    const max = create();
    maximizeInPlaceFromFloatsToRef(left, right.x, right.y, right.z, max);
    return max;
  }
  Vector34.maximize = maximize;
  function distance(value1, value2) {
    return Math.sqrt(distanceSquared(value1, value2));
  }
  Vector34.distance = distance;
  function distanceSquared(value1, value2) {
    const x = value1.x - value2.x;
    const y = value1.y - value2.y;
    const z = value1.z - value2.z;
    return x * x + y * y + z * z;
  }
  Vector34.distanceSquared = distanceSquared;
  function center(value1, value2) {
    const center2 = add2(value1, value2);
    scaleToRef(center2, 0.5, center2);
    return center2;
  }
  Vector34.center = center;
  function rotationFromAxis(axis1, axis2, axis3) {
    const rotation = Zero();
    rotationFromAxisToRef(axis1, axis2, axis3, rotation);
    return rotation;
  }
  Vector34.rotationFromAxis = rotationFromAxis;
  function rotationFromAxisToRef(axis1, axis2, axis3, result) {
    const quat = Quaternion.create();
    Quaternion.fromAxisToRotationQuaternionToRef(axis1, axis2, axis3, quat);
    copyFrom(Quaternion.toEulerAngles(quat), result);
  }
  Vector34.rotationFromAxisToRef = rotationFromAxisToRef;
  function toString2(vector) {
    return `(${vector.x}, ${vector.y}, ${vector.z})`;
  }
  Vector34.toString = toString2;
  function getHashCode(vector) {
    let hash2 = vector.x || 0;
    hash2 = hash2 * 397 ^ (vector.y || 0);
    hash2 = hash2 * 397 ^ (vector.z || 0);
    return hash2;
  }
  Vector34.getHashCode = getHashCode;
  function equals2(vector1, vector2) {
    return vector1.x === vector2.x && vector1.y === vector2.y && vector1.z === vector2.z;
  }
  Vector34.equals = equals2;
  function equalsWithEpsilon(vector1, vector2, epsilon = Epsilon) {
    return Scalar.withinEpsilon(vector1.x, vector2.x, epsilon) && Scalar.withinEpsilon(vector1.y, vector2.y, epsilon) && Scalar.withinEpsilon(vector1.z, vector2.z, epsilon);
  }
  Vector34.equalsWithEpsilon = equalsWithEpsilon;
  function equalsToFloats(vector, x, y, z) {
    return vector.x === x && vector.y === y && vector.z === z;
  }
  Vector34.equalsToFloats = equalsToFloats;
  function multiply2(vector1, vector2) {
    const result = create();
    multiplyToRef(vector1, vector2, result);
    return result;
  }
  Vector34.multiply = multiply2;
  function multiplyToRef(vector1, vector2, result) {
    result.x = vector1.x * vector2.x;
    result.y = vector1.y * vector2.y;
    result.z = vector1.z * vector2.z;
  }
  Vector34.multiplyToRef = multiplyToRef;
  function multiplyByFloatsToRef(vector1, x, y, z, result) {
    result.x = vector1.x * x;
    result.y = vector1.y * y;
    result.z = vector1.z * z;
  }
  Vector34.multiplyByFloatsToRef = multiplyByFloatsToRef;
  function multiplyByFloats(vector1, x, y, z) {
    const result = create();
    multiplyByFloatsToRef(vector1, x, y, z, result);
    return result;
  }
  Vector34.multiplyByFloats = multiplyByFloats;
  function divide2(vector1, vector2) {
    return {
      x: vector1.x / vector2.x,
      y: vector1.y / vector2.y,
      z: vector1.z / vector2.z
    };
  }
  Vector34.divide = divide2;
  function divideToRef(vector1, vector2, result) {
    result.x = vector1.x / vector2.x;
    result.y = vector1.y / vector2.y;
    result.z = vector1.z / vector2.z;
  }
  Vector34.divideToRef = divideToRef;
  function maximizeInPlaceFromFloatsToRef(vector1, x, y, z, result) {
    if (x > vector1.x) {
      result.x = x;
    } else {
      result.x = vector1.x;
    }
    if (y > vector1.y) {
      result.y = y;
    } else {
      result.y = vector1.y;
    }
    if (z > vector1.z) {
      result.z = z;
    } else {
      result.z = vector1.z;
    }
  }
  Vector34.maximizeInPlaceFromFloatsToRef = maximizeInPlaceFromFloatsToRef;
  function minimizeInPlaceFromFloatsToRef(vector1, x, y, z, result) {
    if (x < vector1.x) {
      result.x = x;
    } else {
      result.x = vector1.x;
    }
    if (y < vector1.y) {
      result.y = y;
    } else {
      result.y = vector1.y;
    }
    if (z < vector1.z) {
      result.z = z;
    } else {
      result.z = vector1.z;
    }
  }
  Vector34.minimizeInPlaceFromFloatsToRef = minimizeInPlaceFromFloatsToRef;
  function floor(vector1) {
    return create(Math.floor(vector1.x), Math.floor(vector1.y), Math.floor(vector1.z));
  }
  Vector34.floor = floor;
  function fract(vector1) {
    return create(vector1.x - Math.floor(vector1.x), vector1.y - Math.floor(vector1.y), vector1.z - Math.floor(vector1.z));
  }
  Vector34.fract = fract;
  function Zero() {
    return create(0, 0, 0);
  }
  Vector34.Zero = Zero;
  function One() {
    return create(1, 1, 1);
  }
  Vector34.One = One;
  function Up() {
    return create(0, 1, 0);
  }
  Vector34.Up = Up;
  function Down() {
    return create(0, -1, 0);
  }
  Vector34.Down = Down;
  function Forward() {
    return create(0, 0, 1);
  }
  Vector34.Forward = Forward;
  function Backward() {
    return create(0, 0, -1);
  }
  Vector34.Backward = Backward;
  function Right() {
    return create(1, 0, 0);
  }
  Vector34.Right = Right;
  function Left() {
    return create(-1, 0, 0);
  }
  Vector34.Left = Left;
  function Random() {
    return create(Math.random(), Math.random(), Math.random());
  }
  Vector34.Random = Random;
})(Vector3 || (Vector3 = {}));

// node_modules/@dcl/ecs-math/dist/Plane.js
var Plane;
(function(Plane2) {
  function create(a, b, c, d) {
    return {
      normal: Vector3.create(a, b, c),
      d
    };
  }
  Plane2.create = create;
  function fromArray(array) {
    return create(array[0], array[1], array[2], array[3]);
  }
  Plane2.fromArray = fromArray;
  function fromPoints(_point1, _point2, _point3) {
    const result = create(0, 0, 0, 0);
    return result;
  }
  Plane2.fromPoints = fromPoints;
  function romPositionAndNormal(origin, normal) {
    const result = create(0, 0, 0, 0);
    result.normal = Vector3.normalize(normal);
    result.d = -(normal.x * origin.x + normal.y * origin.y + normal.z * origin.z);
    return result;
  }
  Plane2.romPositionAndNormal = romPositionAndNormal;
  function signedDistanceToPlaneFromPositionAndNormal(origin, normal, point) {
    const d = -(normal.x * origin.x + normal.y * origin.y + normal.z * origin.z);
    return Vector3.dot(point, normal) + d;
  }
  Plane2.signedDistanceToPlaneFromPositionAndNormal = signedDistanceToPlaneFromPositionAndNormal;
  function asArray(plane) {
    return [plane.normal.x, plane.normal.y, plane.normal.z, plane.d];
  }
  Plane2.asArray = asArray;
  function clone(plane) {
    return create(plane.normal.x, plane.normal.y, plane.normal.z, plane.d);
  }
  Plane2.clone = clone;
  function getHashCode(_plane) {
    return 0;
  }
  Plane2.getHashCode = getHashCode;
  function normalize(plane) {
    const result = create(0, 0, 0, 0);
    const norm = Math.sqrt(plane.normal.x * plane.normal.x + plane.normal.y * plane.normal.y + plane.normal.z * plane.normal.z);
    let magnitude = 0;
    if (norm !== 0) {
      magnitude = 1 / norm;
    }
    result.normal.x = plane.normal.x * magnitude;
    result.normal.y = plane.normal.y * magnitude;
    result.normal.z = plane.normal.z * magnitude;
    result.d *= magnitude;
    return plane;
  }
  Plane2.normalize = normalize;
  function transform(plane, transformation) {
    const transposedMatrix = Matrix.create();
    Matrix.transposeToRef(transformation, transposedMatrix);
    const m = transposedMatrix._m;
    const x = plane.normal.x;
    const y = plane.normal.y;
    const z = plane.normal.z;
    const d = plane.d;
    const normalX = x * m[0] + y * m[1] + z * m[2] + d * m[3];
    const normalY = x * m[4] + y * m[5] + z * m[6] + d * m[7];
    const normalZ = x * m[8] + y * m[9] + z * m[10] + d * m[11];
    const finalD = x * m[12] + y * m[13] + z * m[14] + d * m[15];
    return create(normalX, normalY, normalZ, finalD);
  }
  Plane2.transform = transform;
  function dotCoordinate(plane, point) {
    return plane.normal.x * point.x + plane.normal.y * point.y + plane.normal.z * point.z + plane.d;
  }
  Plane2.dotCoordinate = dotCoordinate;
  function copyFromPoints(point1, point2, point3) {
    const x1 = point2.x - point1.x;
    const y1 = point2.y - point1.y;
    const z1 = point2.z - point1.z;
    const x2 = point3.x - point1.x;
    const y2 = point3.y - point1.y;
    const z2 = point3.z - point1.z;
    const yz = y1 * z2 - z1 * y2;
    const xz = z1 * x2 - x1 * z2;
    const xy = x1 * y2 - y1 * x2;
    const pyth = Math.sqrt(yz * yz + xz * xz + xy * xy);
    let invPyth;
    if (pyth !== 0) {
      invPyth = 1 / pyth;
    } else {
      invPyth = 0;
    }
    const normal = Vector3.create(yz * invPyth, xz * invPyth, xy * invPyth);
    return {
      normal,
      d: -(normal.x * point1.x + normal.y * point1.y + normal.z * point1.z)
    };
  }
  Plane2.copyFromPoints = copyFromPoints;
  function isFrontFacingTo(plane, direction, epsilon) {
    const dot = Vector3.dot(plane.normal, direction);
    return dot <= epsilon;
  }
  Plane2.isFrontFacingTo = isFrontFacingTo;
  function signedDistanceTo(plane, point) {
    return Vector3.dot(point, plane.normal) + plane.d;
  }
  Plane2.signedDistanceTo = signedDistanceTo;
})(Plane || (Plane = {}));

// node_modules/@dcl/ecs-math/dist/Matrix.js
var Matrix;
(function(Matrix2) {
  function m(self2) {
    return self2._m;
  }
  Matrix2.m = m;
  let _updateFlagSeed = 0;
  const _identityReadonly = {};
  function IdentityReadonly() {
    return _identityReadonly;
  }
  Matrix2.IdentityReadonly = IdentityReadonly;
  function create() {
    const newMatrix = {
      updateFlag: 0,
      isIdentity: false,
      isIdentity3x2: true,
      _isIdentityDirty: true,
      _isIdentity3x2Dirty: true,
      _m: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    };
    _updateIdentityStatus(newMatrix, false);
    return newMatrix;
  }
  Matrix2.create = create;
  function fromArray(array, offset = 0) {
    const result = create();
    fromArrayToRef(array, offset, result);
    return result;
  }
  Matrix2.fromArray = fromArray;
  function fromArrayToRef(array, offset, result) {
    for (let index = 0; index < 16; index++) {
      result._m[index] = array[index + offset];
    }
    _markAsUpdated(result);
  }
  Matrix2.fromArrayToRef = fromArrayToRef;
  function fromFloatArrayToRefScaled(array, offset, scale2, result) {
    for (let index = 0; index < 16; index++) {
      result._m[index] = array[index + offset] * scale2;
    }
    _markAsUpdated(result);
  }
  Matrix2.fromFloatArrayToRefScaled = fromFloatArrayToRefScaled;
  function fromValuesToRef(initialM11, initialM12, initialM13, initialM14, initialM21, initialM22, initialM23, initialM24, initialM31, initialM32, initialM33, initialM34, initialM41, initialM42, initialM43, initialM44, result) {
    const m2 = result._m;
    m2[0] = initialM11;
    m2[1] = initialM12;
    m2[2] = initialM13;
    m2[3] = initialM14;
    m2[4] = initialM21;
    m2[5] = initialM22;
    m2[6] = initialM23;
    m2[7] = initialM24;
    m2[8] = initialM31;
    m2[9] = initialM32;
    m2[10] = initialM33;
    m2[11] = initialM34;
    m2[12] = initialM41;
    m2[13] = initialM42;
    m2[14] = initialM43;
    m2[15] = initialM44;
    _markAsUpdated(result);
  }
  Matrix2.fromValuesToRef = fromValuesToRef;
  function fromValues(initialM11, initialM12, initialM13, initialM14, initialM21, initialM22, initialM23, initialM24, initialM31, initialM32, initialM33, initialM34, initialM41, initialM42, initialM43, initialM44) {
    const result = create();
    const m2 = result._m;
    m2[0] = initialM11;
    m2[1] = initialM12;
    m2[2] = initialM13;
    m2[3] = initialM14;
    m2[4] = initialM21;
    m2[5] = initialM22;
    m2[6] = initialM23;
    m2[7] = initialM24;
    m2[8] = initialM31;
    m2[9] = initialM32;
    m2[10] = initialM33;
    m2[11] = initialM34;
    m2[12] = initialM41;
    m2[13] = initialM42;
    m2[14] = initialM43;
    m2[15] = initialM44;
    _markAsUpdated(result);
    return result;
  }
  Matrix2.fromValues = fromValues;
  function compose(scale2, rotation, translation2) {
    const result = create();
    composeToRef(scale2, rotation, translation2, result);
    return result;
  }
  Matrix2.compose = compose;
  function composeToRef(scale2, rotation, translation2, result) {
    const tmpMatrix = [create(), create(), create()];
    scalingToRef(scale2.x, scale2.y, scale2.z, tmpMatrix[1]);
    fromQuaternionToRef(rotation, tmpMatrix[0]);
    multiplyToRef(tmpMatrix[1], tmpMatrix[0], result);
    setTranslation(result, translation2);
  }
  Matrix2.composeToRef = composeToRef;
  function Identity() {
    const identity = fromValues(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
    _updateIdentityStatus(identity, true);
    return identity;
  }
  Matrix2.Identity = Identity;
  function IdentityToRef(result) {
    fromValuesToRef(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, result);
    _updateIdentityStatus(result, true);
  }
  Matrix2.IdentityToRef = IdentityToRef;
  function Zero() {
    const zero = fromValues(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    _updateIdentityStatus(zero, false);
    return zero;
  }
  Matrix2.Zero = Zero;
  function RotationX(angle) {
    const result = create();
    rotationXToRef(angle, result);
    return result;
  }
  Matrix2.RotationX = RotationX;
  function rotationXToRef(angle, result) {
    const s = Math.sin(angle);
    const c = Math.cos(angle);
    fromValuesToRef(1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, result);
    _updateIdentityStatus(result, c === 1 && s === 0);
  }
  Matrix2.rotationXToRef = rotationXToRef;
  function rotationY(angle) {
    const result = create();
    rotationYToRef(angle, result);
    return result;
  }
  Matrix2.rotationY = rotationY;
  function rotationYToRef(angle, result) {
    const s = Math.sin(angle);
    const c = Math.cos(angle);
    fromValuesToRef(c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1, result);
    _updateIdentityStatus(result, c === 1 && s === 0);
  }
  Matrix2.rotationYToRef = rotationYToRef;
  function rotationZ(angle) {
    const result = create();
    rotationZToRef(angle, result);
    return result;
  }
  Matrix2.rotationZ = rotationZ;
  function rotationZToRef(angle, result) {
    const s = Math.sin(angle);
    const c = Math.cos(angle);
    fromValuesToRef(c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, result);
    _updateIdentityStatus(result, c === 1 && s === 0);
  }
  Matrix2.rotationZToRef = rotationZToRef;
  function rotationAxis(axis, angle) {
    const result = create();
    rotationAxisToRef(axis, angle, result);
    return result;
  }
  Matrix2.rotationAxis = rotationAxis;
  function rotationAxisToRef(_axis, angle, result) {
    const s = Math.sin(-angle);
    const c = Math.cos(-angle);
    const c1 = 1 - c;
    const axis = Vector3.normalize(_axis);
    const m2 = result._m;
    m2[0] = axis.x * axis.x * c1 + c;
    m2[1] = axis.x * axis.y * c1 - axis.z * s;
    m2[2] = axis.x * axis.z * c1 + axis.y * s;
    m2[3] = 0;
    m2[4] = axis.y * axis.x * c1 + axis.z * s;
    m2[5] = axis.y * axis.y * c1 + c;
    m2[6] = axis.y * axis.z * c1 - axis.x * s;
    m2[7] = 0;
    m2[8] = axis.z * axis.x * c1 - axis.y * s;
    m2[9] = axis.z * axis.y * c1 + axis.x * s;
    m2[10] = axis.z * axis.z * c1 + c;
    m2[11] = 0;
    m2[12] = 0;
    m2[13] = 0;
    m2[14] = 0;
    m2[15] = 1;
    _markAsUpdated(result);
  }
  Matrix2.rotationAxisToRef = rotationAxisToRef;
  function rotationYawPitchRoll(yaw, pitch, roll) {
    const result = create();
    rotationYawPitchRollToRef(yaw, pitch, roll, result);
    return result;
  }
  Matrix2.rotationYawPitchRoll = rotationYawPitchRoll;
  function rotationYawPitchRollToRef(yaw, pitch, roll, result) {
    const quaternionResult = Quaternion.Zero();
    Quaternion.fromRotationYawPitchRollToRef(yaw, pitch, roll, quaternionResult);
    fromQuaternionToRef(quaternionResult, result);
  }
  Matrix2.rotationYawPitchRollToRef = rotationYawPitchRollToRef;
  function scaling(x, y, z) {
    const result = create();
    scalingToRef(x, y, z, result);
    return result;
  }
  Matrix2.scaling = scaling;
  function scalingToRef(x, y, z, result) {
    fromValuesToRef(x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1, result);
    _updateIdentityStatus(result, x === 1 && y === 1 && z === 1);
  }
  Matrix2.scalingToRef = scalingToRef;
  function translation(x, y, z) {
    const result = create();
    translationToRef(x, y, z, result);
    return result;
  }
  Matrix2.translation = translation;
  function translationToRef(x, y, z, result) {
    fromValuesToRef(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1, result);
    _updateIdentityStatus(result, x === 0 && y === 0 && z === 0);
  }
  Matrix2.translationToRef = translationToRef;
  function lerp(startValue, endValue, gradient) {
    const result = create();
    lerpToRef(startValue, endValue, gradient, result);
    return result;
  }
  Matrix2.lerp = lerp;
  function lerpToRef(startValue, endValue, gradient, result) {
    for (let index = 0; index < 16; index++) {
      result._m[index] = startValue._m[index] * (1 - gradient) + endValue._m[index] * gradient;
    }
    _markAsUpdated(result);
  }
  Matrix2.lerpToRef = lerpToRef;
  function decomposeLerp(startValue, endValue, gradient) {
    const result = create();
    decomposeLerpToRef(startValue, endValue, gradient, result);
    return result;
  }
  Matrix2.decomposeLerp = decomposeLerp;
  function decomposeLerpToRef(startValue, endValue, gradient, result) {
    const startScale = Vector3.Zero();
    const startRotation = Quaternion.Zero();
    const startTranslation = Vector3.Zero();
    decompose(startValue, startScale, startRotation, startTranslation);
    const endScale = Vector3.Zero();
    const endRotation = Quaternion.Zero();
    const endTranslation = Vector3.Zero();
    decompose(endValue, endScale, endRotation, endTranslation);
    const resultScale = Vector3.Zero();
    Vector3.lerpToRef(startScale, endScale, gradient, resultScale);
    const resultRotation = Quaternion.Zero();
    Quaternion.slerpToRef(startRotation, endRotation, gradient, resultRotation);
    const resultTranslation = Vector3.Zero();
    Vector3.lerpToRef(startTranslation, endTranslation, gradient, resultTranslation);
    composeToRef(resultScale, resultRotation, resultTranslation, result);
  }
  Matrix2.decomposeLerpToRef = decomposeLerpToRef;
  function LookAtLH(eye, target, up) {
    const result = create();
    lookAtLHToRef(eye, target, up, result);
    return result;
  }
  Matrix2.LookAtLH = LookAtLH;
  function lookAtLHToRef(eye, target, up, result) {
    const xAxis = Vector3.Zero();
    const yAxis = Vector3.Zero();
    const zAxis = Vector3.Zero();
    Vector3.subtractToRef(target, eye, zAxis);
    Vector3.normalizeToRef(zAxis, zAxis);
    Vector3.crossToRef(up, zAxis, xAxis);
    const xSquareLength = Vector3.lengthSquared(xAxis);
    if (xSquareLength === 0) {
      xAxis.x = 1;
    } else {
      Vector3.normalizeFromLengthToRef(xAxis, Math.sqrt(xSquareLength), xAxis);
    }
    Vector3.crossToRef(zAxis, xAxis, yAxis);
    Vector3.normalizeToRef(yAxis, yAxis);
    const ex = -Vector3.dot(xAxis, eye);
    const ey = -Vector3.dot(yAxis, eye);
    const ez = -Vector3.dot(zAxis, eye);
    fromValuesToRef(xAxis.x, yAxis.x, zAxis.x, 0, xAxis.y, yAxis.y, zAxis.y, 0, xAxis.z, yAxis.z, zAxis.z, 0, ex, ey, ez, 1, result);
  }
  Matrix2.lookAtLHToRef = lookAtLHToRef;
  function lookAtRH(eye, target, up) {
    const result = create();
    lookAtRHToRef(eye, target, up, result);
    return result;
  }
  Matrix2.lookAtRH = lookAtRH;
  function lookAtRHToRef(eye, target, up, result) {
    const xAxis = Vector3.Zero();
    const yAxis = Vector3.Zero();
    const zAxis = Vector3.Zero();
    Vector3.subtractToRef(eye, target, zAxis);
    Vector3.normalizeToRef(zAxis, zAxis);
    Vector3.crossToRef(up, zAxis, xAxis);
    const xSquareLength = Vector3.lengthSquared(xAxis);
    if (xSquareLength === 0) {
      xAxis.x = 1;
    } else {
      Vector3.normalizeFromLengthToRef(xAxis, Math.sqrt(xSquareLength), xAxis);
    }
    Vector3.crossToRef(zAxis, xAxis, yAxis);
    Vector3.normalizeToRef(yAxis, yAxis);
    const ex = -Vector3.dot(xAxis, eye);
    const ey = -Vector3.dot(yAxis, eye);
    const ez = -Vector3.dot(zAxis, eye);
    fromValuesToRef(xAxis.x, yAxis.x, zAxis.x, 0, xAxis.y, yAxis.y, zAxis.y, 0, xAxis.z, yAxis.z, zAxis.z, 0, ex, ey, ez, 1, result);
  }
  Matrix2.lookAtRHToRef = lookAtRHToRef;
  function orthoLH(width, height, znear, zfar) {
    const matrix = create();
    orthoLHToRef(width, height, znear, zfar, matrix);
    return matrix;
  }
  Matrix2.orthoLH = orthoLH;
  function orthoLHToRef(width, height, znear, zfar, result) {
    const n = znear;
    const f = zfar;
    const a = 2 / width;
    const b = 2 / height;
    const c = 2 / (f - n);
    const d = -(f + n) / (f - n);
    fromValuesToRef(a, 0, 0, 0, 0, b, 0, 0, 0, 0, c, 0, 0, 0, d, 1, result);
    _updateIdentityStatus(result, a === 1 && b === 1 && c === 1 && d === 0);
  }
  Matrix2.orthoLHToRef = orthoLHToRef;
  function OrthoOffCenterLH(left, right, bottom, top, znear, zfar) {
    const matrix = create();
    orthoOffCenterLHToRef(left, right, bottom, top, znear, zfar, matrix);
    return matrix;
  }
  Matrix2.OrthoOffCenterLH = OrthoOffCenterLH;
  function orthoOffCenterLHToRef(left, right, bottom, top, znear, zfar, result) {
    const n = znear;
    const f = zfar;
    const a = 2 / (right - left);
    const b = 2 / (top - bottom);
    const c = 2 / (f - n);
    const d = -(f + n) / (f - n);
    const i0 = (left + right) / (left - right);
    const i1 = (top + bottom) / (bottom - top);
    fromValuesToRef(a, 0, 0, 0, 0, b, 0, 0, 0, 0, c, 0, i0, i1, d, 1, result);
    _markAsUpdated(result);
  }
  Matrix2.orthoOffCenterLHToRef = orthoOffCenterLHToRef;
  function orthoOffCenterRH(left, right, bottom, top, znear, zfar) {
    const matrix = create();
    orthoOffCenterRHToRef(left, right, bottom, top, znear, zfar, matrix);
    return matrix;
  }
  Matrix2.orthoOffCenterRH = orthoOffCenterRH;
  function orthoOffCenterRHToRef(left, right, bottom, top, znear, zfar, result) {
    orthoOffCenterLHToRef(left, right, bottom, top, znear, zfar, result);
    result._m[10] *= -1;
  }
  Matrix2.orthoOffCenterRHToRef = orthoOffCenterRHToRef;
  function perspectiveLH(width, height, znear, zfar) {
    const matrix = create();
    const n = znear;
    const f = zfar;
    const a = 2 * n / width;
    const b = 2 * n / height;
    const c = (f + n) / (f - n);
    const d = -2 * f * n / (f - n);
    fromValuesToRef(a, 0, 0, 0, 0, b, 0, 0, 0, 0, c, 1, 0, 0, d, 0, matrix);
    _updateIdentityStatus(matrix, false);
    return matrix;
  }
  Matrix2.perspectiveLH = perspectiveLH;
  function perspectiveFovLH(fov, aspect, znear, zfar) {
    const matrix = create();
    perspectiveFovLHToRef(fov, aspect, znear, zfar, matrix);
    return matrix;
  }
  Matrix2.perspectiveFovLH = perspectiveFovLH;
  function perspectiveFovLHToRef(fov, aspect, znear, zfar, result, isVerticalFovFixed = true) {
    const n = znear;
    const f = zfar;
    const t = 1 / Math.tan(fov * 0.5);
    const a = isVerticalFovFixed ? t / aspect : t;
    const b = isVerticalFovFixed ? t : t * aspect;
    const c = (f + n) / (f - n);
    const d = -2 * f * n / (f - n);
    fromValuesToRef(a, 0, 0, 0, 0, b, 0, 0, 0, 0, c, 1, 0, 0, d, 0, result);
    _updateIdentityStatus(result, false);
  }
  Matrix2.perspectiveFovLHToRef = perspectiveFovLHToRef;
  function PerspectiveFovRH(fov, aspect, znear, zfar) {
    const matrix = create();
    perspectiveFovRHToRef(fov, aspect, znear, zfar, matrix);
    return matrix;
  }
  Matrix2.PerspectiveFovRH = PerspectiveFovRH;
  function perspectiveFovRHToRef(fov, aspect, znear, zfar, result, isVerticalFovFixed = true) {
    const n = znear;
    const f = zfar;
    const t = 1 / Math.tan(fov * 0.5);
    const a = isVerticalFovFixed ? t / aspect : t;
    const b = isVerticalFovFixed ? t : t * aspect;
    const c = -(f + n) / (f - n);
    const d = -2 * f * n / (f - n);
    fromValuesToRef(a, 0, 0, 0, 0, b, 0, 0, 0, 0, c, -1, 0, 0, d, 0, result);
    _updateIdentityStatus(result, false);
  }
  Matrix2.perspectiveFovRHToRef = perspectiveFovRHToRef;
  function perspectiveFovWebVRToRef(fov, znear, zfar, result, rightHanded = false) {
    const rightHandedFactor = rightHanded ? -1 : 1;
    const upTan = Math.tan(fov.upDegrees * Math.PI / 180);
    const downTan = Math.tan(fov.downDegrees * Math.PI / 180);
    const leftTan = Math.tan(fov.leftDegrees * Math.PI / 180);
    const rightTan = Math.tan(fov.rightDegrees * Math.PI / 180);
    const xScale = 2 / (leftTan + rightTan);
    const yScale = 2 / (upTan + downTan);
    const m2 = result._m;
    m2[0] = xScale;
    m2[1] = m2[2] = m2[3] = m2[4] = 0;
    m2[5] = yScale;
    m2[6] = m2[7] = 0;
    m2[8] = (leftTan - rightTan) * xScale * 0.5;
    m2[9] = -((upTan - downTan) * yScale * 0.5);
    m2[10] = -zfar / (znear - zfar);
    m2[11] = 1 * rightHandedFactor;
    m2[12] = m2[13] = m2[15] = 0;
    m2[14] = -(2 * zfar * znear) / (zfar - znear);
    _markAsUpdated(result);
  }
  Matrix2.perspectiveFovWebVRToRef = perspectiveFovWebVRToRef;
  function GetAsMatrix2x2(matrix) {
    return [matrix._m[0], matrix._m[1], matrix._m[4], matrix._m[5]];
  }
  Matrix2.GetAsMatrix2x2 = GetAsMatrix2x2;
  function GetAsMatrix3x3(matrix) {
    return [
      matrix._m[0],
      matrix._m[1],
      matrix._m[2],
      matrix._m[4],
      matrix._m[5],
      matrix._m[6],
      matrix._m[8],
      matrix._m[9],
      matrix._m[10]
    ];
  }
  Matrix2.GetAsMatrix3x3 = GetAsMatrix3x3;
  function transpose(matrix) {
    const result = create();
    transposeToRef(matrix, result);
    return result;
  }
  Matrix2.transpose = transpose;
  function transposeToRef(matrix, result) {
    const rm = result._m;
    const mm = matrix._m;
    rm[0] = mm[0];
    rm[1] = mm[4];
    rm[2] = mm[8];
    rm[3] = mm[12];
    rm[4] = mm[1];
    rm[5] = mm[5];
    rm[6] = mm[9];
    rm[7] = mm[13];
    rm[8] = mm[2];
    rm[9] = mm[6];
    rm[10] = mm[10];
    rm[11] = mm[14];
    rm[12] = mm[3];
    rm[13] = mm[7];
    rm[14] = mm[11];
    rm[15] = mm[15];
    _updateIdentityStatus(result, matrix.isIdentity, matrix._isIdentityDirty);
  }
  Matrix2.transposeToRef = transposeToRef;
  function reflection(plane) {
    const matrix = create();
    reflectionToRef(plane, matrix);
    return matrix;
  }
  Matrix2.reflection = reflection;
  function reflectionToRef(_plane, result) {
    const plane = Plane.normalize(_plane);
    const x = plane.normal.x;
    const y = plane.normal.y;
    const z = plane.normal.z;
    const temp = -2 * x;
    const temp2 = -2 * y;
    const temp3 = -2 * z;
    fromValuesToRef(temp * x + 1, temp2 * x, temp3 * x, 0, temp * y, temp2 * y + 1, temp3 * y, 0, temp * z, temp2 * z, temp3 * z + 1, 0, temp * plane.d, temp2 * plane.d, temp3 * plane.d, 1, result);
  }
  Matrix2.reflectionToRef = reflectionToRef;
  function fromXYZAxesToRef(xaxis, yaxis, zaxis, result) {
    fromValuesToRef(xaxis.x, xaxis.y, xaxis.z, 0, yaxis.x, yaxis.y, yaxis.z, 0, zaxis.x, zaxis.y, zaxis.z, 0, 0, 0, 0, 1, result);
  }
  Matrix2.fromXYZAxesToRef = fromXYZAxesToRef;
  function fromQuaternionToRef(quat, result) {
    const xx = quat.x * quat.x;
    const yy = quat.y * quat.y;
    const zz = quat.z * quat.z;
    const xy = quat.x * quat.y;
    const zw = quat.z * quat.w;
    const zx = quat.z * quat.x;
    const yw = quat.y * quat.w;
    const yz = quat.y * quat.z;
    const xw = quat.x * quat.w;
    result._m[0] = 1 - 2 * (yy + zz);
    result._m[1] = 2 * (xy + zw);
    result._m[2] = 2 * (zx - yw);
    result._m[3] = 0;
    result._m[4] = 2 * (xy - zw);
    result._m[5] = 1 - 2 * (zz + xx);
    result._m[6] = 2 * (yz + xw);
    result._m[7] = 0;
    result._m[8] = 2 * (zx + yw);
    result._m[9] = 2 * (yz - xw);
    result._m[10] = 1 - 2 * (yy + xx);
    result._m[11] = 0;
    result._m[12] = 0;
    result._m[13] = 0;
    result._m[14] = 0;
    result._m[15] = 1;
    _markAsUpdated(result);
  }
  Matrix2.fromQuaternionToRef = fromQuaternionToRef;
  function _markAsUpdated(self2) {
    self2.updateFlag = _updateFlagSeed++;
    self2.isIdentity = false;
    self2.isIdentity3x2 = false;
    self2._isIdentityDirty = true;
    self2._isIdentity3x2Dirty = true;
  }
  function isIdentityUpdate(self2) {
    if (self2._isIdentityDirty) {
      self2._isIdentityDirty = false;
      const m2 = self2._m;
      self2.isIdentity = m2[0] === 1 && m2[1] === 0 && m2[2] === 0 && m2[3] === 0 && m2[4] === 0 && m2[5] === 1 && m2[6] === 0 && m2[7] === 0 && m2[8] === 0 && m2[9] === 0 && m2[10] === 1 && m2[11] === 0 && m2[12] === 0 && m2[13] === 0 && m2[14] === 0 && m2[15] === 1;
    }
    return self2.isIdentity;
  }
  Matrix2.isIdentityUpdate = isIdentityUpdate;
  function isIdentityAs3x2Update(self2) {
    if (self2._isIdentity3x2Dirty) {
      self2._isIdentity3x2Dirty = false;
      if (self2._m[0] !== 1 || self2._m[5] !== 1 || self2._m[15] !== 1) {
        self2.isIdentity3x2 = false;
      } else if (self2._m[1] !== 0 || self2._m[2] !== 0 || self2._m[3] !== 0 || self2._m[4] !== 0 || self2._m[6] !== 0 || self2._m[7] !== 0 || self2._m[8] !== 0 || self2._m[9] !== 0 || self2._m[10] !== 0 || self2._m[11] !== 0 || self2._m[12] !== 0 || self2._m[13] !== 0 || self2._m[14] !== 0) {
        self2.isIdentity3x2 = false;
      } else {
        self2.isIdentity3x2 = true;
      }
    }
    return self2.isIdentity3x2;
  }
  Matrix2.isIdentityAs3x2Update = isIdentityAs3x2Update;
  function determinant(self2) {
    if (self2.isIdentity === true) {
      return 1;
    }
    const m2 = self2._m;
    const m00 = m2[0], m01 = m2[1], m02 = m2[2], m03 = m2[3];
    const m10 = m2[4], m11 = m2[5], m12 = m2[6], m13 = m2[7];
    const m20 = m2[8], m21 = m2[9], m22 = m2[10], m23 = m2[11];
    const m30 = m2[12], m31 = m2[13], m32 = m2[14], m33 = m2[15];
    const det_22_33 = m22 * m33 - m32 * m23;
    const det_21_33 = m21 * m33 - m31 * m23;
    const det_21_32 = m21 * m32 - m31 * m22;
    const det_20_33 = m20 * m33 - m30 * m23;
    const det_20_32 = m20 * m32 - m22 * m30;
    const det_20_31 = m20 * m31 - m30 * m21;
    const cofact_00 = +(m11 * det_22_33 - m12 * det_21_33 + m13 * det_21_32);
    const cofact_01 = -(m10 * det_22_33 - m12 * det_20_33 + m13 * det_20_32);
    const cofact_02 = +(m10 * det_21_33 - m11 * det_20_33 + m13 * det_20_31);
    const cofact_03 = -(m10 * det_21_32 - m11 * det_20_32 + m12 * det_20_31);
    return m00 * cofact_00 + m01 * cofact_01 + m02 * cofact_02 + m03 * cofact_03;
  }
  Matrix2.determinant = determinant;
  function toArray(self2) {
    return self2._m;
  }
  Matrix2.toArray = toArray;
  function asArray(self2) {
    return self2._m;
  }
  Matrix2.asArray = asArray;
  function reset(self2) {
    fromValuesToRef(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, self2);
    _updateIdentityStatus(self2, false);
  }
  Matrix2.reset = reset;
  function add2(self2, other) {
    const result = create();
    addToRef(self2, other, result);
    return result;
  }
  Matrix2.add = add2;
  function addToRef(self2, other, result) {
    for (let index = 0; index < 16; index++) {
      result._m[index] = self2._m[index] + other._m[index];
    }
    _markAsUpdated(result);
  }
  Matrix2.addToRef = addToRef;
  function addToSelf(self2, other) {
    for (let index = 0; index < 16; index++) {
      self2._m[index] += other._m[index];
    }
    _markAsUpdated(self2);
  }
  Matrix2.addToSelf = addToSelf;
  function invert(source) {
    const result = create();
    invertToRef(source, result);
    return result;
  }
  Matrix2.invert = invert;
  function invertToRef(source, result) {
    if (source.isIdentity === true) {
      copy(source, result);
      return;
    }
    const m2 = source._m;
    const m00 = m2[0], m01 = m2[1], m02 = m2[2], m03 = m2[3];
    const m10 = m2[4], m11 = m2[5], m12 = m2[6], m13 = m2[7];
    const m20 = m2[8], m21 = m2[9], m22 = m2[10], m23 = m2[11];
    const m30 = m2[12], m31 = m2[13], m32 = m2[14], m33 = m2[15];
    const det_22_33 = m22 * m33 - m32 * m23;
    const det_21_33 = m21 * m33 - m31 * m23;
    const det_21_32 = m21 * m32 - m31 * m22;
    const det_20_33 = m20 * m33 - m30 * m23;
    const det_20_32 = m20 * m32 - m22 * m30;
    const det_20_31 = m20 * m31 - m30 * m21;
    const cofact_00 = +(m11 * det_22_33 - m12 * det_21_33 + m13 * det_21_32);
    const cofact_01 = -(m10 * det_22_33 - m12 * det_20_33 + m13 * det_20_32);
    const cofact_02 = +(m10 * det_21_33 - m11 * det_20_33 + m13 * det_20_31);
    const cofact_03 = -(m10 * det_21_32 - m11 * det_20_32 + m12 * det_20_31);
    const det = m00 * cofact_00 + m01 * cofact_01 + m02 * cofact_02 + m03 * cofact_03;
    if (det === 0) {
      copy(source, result);
      return;
    }
    const detInv = 1 / det;
    const det_12_33 = m12 * m33 - m32 * m13;
    const det_11_33 = m11 * m33 - m31 * m13;
    const det_11_32 = m11 * m32 - m31 * m12;
    const det_10_33 = m10 * m33 - m30 * m13;
    const det_10_32 = m10 * m32 - m30 * m12;
    const det_10_31 = m10 * m31 - m30 * m11;
    const det_12_23 = m12 * m23 - m22 * m13;
    const det_11_23 = m11 * m23 - m21 * m13;
    const det_11_22 = m11 * m22 - m21 * m12;
    const det_10_23 = m10 * m23 - m20 * m13;
    const det_10_22 = m10 * m22 - m20 * m12;
    const det_10_21 = m10 * m21 - m20 * m11;
    const cofact_10 = -(m01 * det_22_33 - m02 * det_21_33 + m03 * det_21_32);
    const cofact_11 = +(m00 * det_22_33 - m02 * det_20_33 + m03 * det_20_32);
    const cofact_12 = -(m00 * det_21_33 - m01 * det_20_33 + m03 * det_20_31);
    const cofact_13 = +(m00 * det_21_32 - m01 * det_20_32 + m02 * det_20_31);
    const cofact_20 = +(m01 * det_12_33 - m02 * det_11_33 + m03 * det_11_32);
    const cofact_21 = -(m00 * det_12_33 - m02 * det_10_33 + m03 * det_10_32);
    const cofact_22 = +(m00 * det_11_33 - m01 * det_10_33 + m03 * det_10_31);
    const cofact_23 = -(m00 * det_11_32 - m01 * det_10_32 + m02 * det_10_31);
    const cofact_30 = -(m01 * det_12_23 - m02 * det_11_23 + m03 * det_11_22);
    const cofact_31 = +(m00 * det_12_23 - m02 * det_10_23 + m03 * det_10_22);
    const cofact_32 = -(m00 * det_11_23 - m01 * det_10_23 + m03 * det_10_21);
    const cofact_33 = +(m00 * det_11_22 - m01 * det_10_22 + m02 * det_10_21);
    fromValuesToRef(cofact_00 * detInv, cofact_10 * detInv, cofact_20 * detInv, cofact_30 * detInv, cofact_01 * detInv, cofact_11 * detInv, cofact_21 * detInv, cofact_31 * detInv, cofact_02 * detInv, cofact_12 * detInv, cofact_22 * detInv, cofact_32 * detInv, cofact_03 * detInv, cofact_13 * detInv, cofact_23 * detInv, cofact_33 * detInv, result);
  }
  Matrix2.invertToRef = invertToRef;
  function addAtIndex(self2, index, value) {
    self2._m[index] += value;
    _markAsUpdated(self2);
  }
  Matrix2.addAtIndex = addAtIndex;
  function multiplyAtIndex(self2, index, value) {
    self2._m[index] *= value;
    _markAsUpdated(self2);
    return self2;
  }
  Matrix2.multiplyAtIndex = multiplyAtIndex;
  function setTranslationFromFloats(self2, x, y, z) {
    self2._m[12] = x;
    self2._m[13] = y;
    self2._m[14] = z;
    _markAsUpdated(self2);
  }
  Matrix2.setTranslationFromFloats = setTranslationFromFloats;
  function setTranslation(self2, vector3) {
    setTranslationFromFloats(self2, vector3.x, vector3.y, vector3.z);
  }
  Matrix2.setTranslation = setTranslation;
  function getTranslation(self2) {
    return Vector3.create(self2._m[12], self2._m[13], self2._m[14]);
  }
  Matrix2.getTranslation = getTranslation;
  function getTranslationToRef(self2, result) {
    result.x = self2._m[12];
    result.y = self2._m[13];
    result.z = self2._m[14];
  }
  Matrix2.getTranslationToRef = getTranslationToRef;
  function removeRotationAndScaling(self2) {
    const m2 = self2._m;
    fromValuesToRef(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, m2[12], m2[13], m2[14], m2[15], self2);
    _updateIdentityStatus(self2, m2[12] === 0 && m2[13] === 0 && m2[14] === 0 && m2[15] === 1);
    return self2;
  }
  Matrix2.removeRotationAndScaling = removeRotationAndScaling;
  function multiply2(self2, other) {
    const result = create();
    multiplyToRef(self2, other, result);
    return result;
  }
  Matrix2.multiply = multiply2;
  function copy(from, dest) {
    copyToArray(from, dest._m);
    _updateIdentityStatus(dest, from.isIdentity, from._isIdentityDirty, from.isIdentity3x2, from._isIdentity3x2Dirty);
  }
  Matrix2.copy = copy;
  function copyToArray(self2, arrayDest, offsetDest = 0) {
    for (let index = 0; index < 16; index++) {
      arrayDest[offsetDest + index] = self2._m[index];
    }
  }
  Matrix2.copyToArray = copyToArray;
  function multiplyToRef(self2, other, result) {
    if (self2.isIdentity) {
      copy(other, result);
      return;
    }
    if (other.isIdentity) {
      copy(self2, result);
      return;
    }
    multiplyToArray(self2, other, result._m, 0);
    _markAsUpdated(result);
  }
  Matrix2.multiplyToRef = multiplyToRef;
  function multiplyToArray(self2, other, result, offset) {
    const m2 = self2._m;
    const otherM = other._m;
    const tm0 = m2[0], tm1 = m2[1], tm2 = m2[2], tm3 = m2[3];
    const tm4 = m2[4], tm5 = m2[5], tm6 = m2[6], tm7 = m2[7];
    const tm8 = m2[8], tm9 = m2[9], tm10 = m2[10], tm11 = m2[11];
    const tm12 = m2[12], tm13 = m2[13], tm14 = m2[14], tm15 = m2[15];
    const om0 = otherM[0], om1 = otherM[1], om2 = otherM[2], om3 = otherM[3];
    const om4 = otherM[4], om5 = otherM[5], om6 = otherM[6], om7 = otherM[7];
    const om8 = otherM[8], om9 = otherM[9], om10 = otherM[10], om11 = otherM[11];
    const om12 = otherM[12], om13 = otherM[13], om14 = otherM[14], om15 = otherM[15];
    result[offset] = tm0 * om0 + tm1 * om4 + tm2 * om8 + tm3 * om12;
    result[offset + 1] = tm0 * om1 + tm1 * om5 + tm2 * om9 + tm3 * om13;
    result[offset + 2] = tm0 * om2 + tm1 * om6 + tm2 * om10 + tm3 * om14;
    result[offset + 3] = tm0 * om3 + tm1 * om7 + tm2 * om11 + tm3 * om15;
    result[offset + 4] = tm4 * om0 + tm5 * om4 + tm6 * om8 + tm7 * om12;
    result[offset + 5] = tm4 * om1 + tm5 * om5 + tm6 * om9 + tm7 * om13;
    result[offset + 6] = tm4 * om2 + tm5 * om6 + tm6 * om10 + tm7 * om14;
    result[offset + 7] = tm4 * om3 + tm5 * om7 + tm6 * om11 + tm7 * om15;
    result[offset + 8] = tm8 * om0 + tm9 * om4 + tm10 * om8 + tm11 * om12;
    result[offset + 9] = tm8 * om1 + tm9 * om5 + tm10 * om9 + tm11 * om13;
    result[offset + 10] = tm8 * om2 + tm9 * om6 + tm10 * om10 + tm11 * om14;
    result[offset + 11] = tm8 * om3 + tm9 * om7 + tm10 * om11 + tm11 * om15;
    result[offset + 12] = tm12 * om0 + tm13 * om4 + tm14 * om8 + tm15 * om12;
    result[offset + 13] = tm12 * om1 + tm13 * om5 + tm14 * om9 + tm15 * om13;
    result[offset + 14] = tm12 * om2 + tm13 * om6 + tm14 * om10 + tm15 * om14;
    result[offset + 15] = tm12 * om3 + tm13 * om7 + tm14 * om11 + tm15 * om15;
  }
  Matrix2.multiplyToArray = multiplyToArray;
  function equals2(self2, value) {
    const other = value;
    if (!other) {
      return false;
    }
    if (self2.isIdentity || other.isIdentity) {
      if (!self2._isIdentityDirty && !other._isIdentityDirty) {
        return self2.isIdentity && other.isIdentity;
      }
    }
    const m2 = self2._m;
    const om = other._m;
    return m2[0] === om[0] && m2[1] === om[1] && m2[2] === om[2] && m2[3] === om[3] && m2[4] === om[4] && m2[5] === om[5] && m2[6] === om[6] && m2[7] === om[7] && m2[8] === om[8] && m2[9] === om[9] && m2[10] === om[10] && m2[11] === om[11] && m2[12] === om[12] && m2[13] === om[13] && m2[14] === om[14] && m2[15] === om[15];
  }
  Matrix2.equals = equals2;
  function clone(self2) {
    const result = create();
    copy(self2, result);
    return result;
  }
  Matrix2.clone = clone;
  function getHashCode(self2) {
    let hash2 = self2._m[0] || 0;
    for (let i = 1; i < 16; i++) {
      hash2 = hash2 * 397 ^ (self2._m[i] || 0);
    }
    return hash2;
  }
  Matrix2.getHashCode = getHashCode;
  function decompose(self2, scale2, rotation, translation2) {
    if (self2.isIdentity) {
      if (translation2) {
        translation2.x = 0;
        translation2.y = 0;
        translation2.z = 0;
      }
      if (scale2) {
        scale2.x = 1;
        scale2.y = 1;
        scale2.z = 1;
      }
      if (rotation) {
        rotation.w = 1;
        rotation.x = 0;
        rotation.y = 0;
        rotation.z = 0;
      }
      return true;
    }
    const m2 = self2._m;
    if (translation2) {
      translation2.x = m2[12];
      translation2.y = m2[13];
      translation2.z = m2[14];
    }
    const usedScale = scale2 || Vector3.Zero();
    usedScale.x = Math.sqrt(m2[0] * m2[0] + m2[1] * m2[1] + m2[2] * m2[2]);
    usedScale.y = Math.sqrt(m2[4] * m2[4] + m2[5] * m2[5] + m2[6] * m2[6]);
    usedScale.z = Math.sqrt(m2[8] * m2[8] + m2[9] * m2[9] + m2[10] * m2[10]);
    if (determinant(self2) <= 0) {
      usedScale.y *= -1;
    }
    if (usedScale.x === 0 || usedScale.y === 0 || usedScale.z === 0) {
      if (rotation) {
        rotation.w = 1;
        rotation.x = 0;
        rotation.y = 0;
        rotation.z = 0;
      }
      return false;
    }
    if (rotation) {
      const sx = 1 / usedScale.x, sy = 1 / usedScale.y, sz = 1 / usedScale.z;
      const tmpMatrix = create();
      fromValuesToRef(m2[0] * sx, m2[1] * sx, m2[2] * sx, 0, m2[4] * sy, m2[5] * sy, m2[6] * sy, 0, m2[8] * sz, m2[9] * sz, m2[10] * sz, 0, 0, 0, 0, 1, tmpMatrix);
      Quaternion.fromRotationMatrixToRef(tmpMatrix, rotation);
    }
    return true;
  }
  Matrix2.decompose = decompose;
  function setRowFromFloats(self2, index, x, y, z, w2) {
    if (index < 0 || index > 3) {
      return;
    }
    const i = index * 4;
    self2._m[i + 0] = x;
    self2._m[i + 1] = y;
    self2._m[i + 2] = z;
    self2._m[i + 3] = w2;
    _markAsUpdated(self2);
  }
  Matrix2.setRowFromFloats = setRowFromFloats;
  function scale(self2, scale2) {
    const result = create();
    scaleToRef(self2, scale2, result);
    return result;
  }
  Matrix2.scale = scale;
  function scaleToRef(self2, scale2, result) {
    for (let index = 0; index < 16; index++) {
      result._m[index] = self2._m[index] * scale2;
    }
    _markAsUpdated(result);
  }
  Matrix2.scaleToRef = scaleToRef;
  function scaleAndAddToRef(self2, scale2, result) {
    for (let index = 0; index < 16; index++) {
      result._m[index] += self2._m[index] * scale2;
    }
    _markAsUpdated(result);
  }
  Matrix2.scaleAndAddToRef = scaleAndAddToRef;
  function normalMatrixToRef(self2, ref) {
    const tmp = create();
    invertToRef(self2, tmp);
    transposeToRef(tmp, ref);
    const m2 = ref._m;
    fromValuesToRef(m2[0], m2[1], m2[2], 0, m2[4], m2[5], m2[6], 0, m2[8], m2[9], m2[10], 0, 0, 0, 0, 1, ref);
  }
  Matrix2.normalMatrixToRef = normalMatrixToRef;
  function getRotationMatrix(self2) {
    const result = create();
    getRotationMatrixToRef(self2, result);
    return result;
  }
  Matrix2.getRotationMatrix = getRotationMatrix;
  function getRotationMatrixToRef(self2, result) {
    const scale2 = Vector3.Zero();
    if (!decompose(self2, scale2)) {
      result = Identity();
      return;
    }
    const m2 = self2._m;
    const sx = 1 / scale2.x, sy = 1 / scale2.y, sz = 1 / scale2.z;
    fromValuesToRef(m2[0] * sx, m2[1] * sx, m2[2] * sx, 0, m2[4] * sy, m2[5] * sy, m2[6] * sy, 0, m2[8] * sz, m2[9] * sz, m2[10] * sz, 0, 0, 0, 0, 1, result);
  }
  Matrix2.getRotationMatrixToRef = getRotationMatrixToRef;
  function toggleModelMatrixHandInPlace(self2) {
    self2._m[2] *= -1;
    self2._m[6] *= -1;
    self2._m[8] *= -1;
    self2._m[9] *= -1;
    self2._m[14] *= -1;
    _markAsUpdated(self2);
  }
  Matrix2.toggleModelMatrixHandInPlace = toggleModelMatrixHandInPlace;
  function toggleProjectionMatrixHandInPlace(self2) {
    self2._m[8] *= -1;
    self2._m[9] *= -1;
    self2._m[10] *= -1;
    self2._m[11] *= -1;
    _markAsUpdated(self2);
  }
  Matrix2.toggleProjectionMatrixHandInPlace = toggleProjectionMatrixHandInPlace;
  function _updateIdentityStatus(self2, isIdentity, isIdentityDirty = false, isIdentity3x2 = false, isIdentity3x2Dirty = true) {
    self2.updateFlag = _updateFlagSeed++;
    self2.isIdentity = isIdentity;
    self2.isIdentity3x2 = isIdentity || isIdentity3x2;
    self2._isIdentityDirty = self2.isIdentity ? false : isIdentityDirty;
    self2._isIdentity3x2Dirty = self2.isIdentity3x2 ? false : isIdentity3x2Dirty;
  }
})(Matrix || (Matrix = {}));

// node_modules/@dcl/ecs-math/dist/Quaternion.js
var Quaternion;
(function(Quaternion3) {
  function create(x = 0, y = 0, z = 0, w2 = 1) {
    return { x, y, z, w: w2 };
  }
  Quaternion3.create = create;
  function add2(q1, q2) {
    return { x: q1.x + q2.x, y: q1.y + q2.y, z: q1.z + q2.z, w: q1.w + q2.w };
  }
  Quaternion3.add = add2;
  function fromRotationYawPitchRoll(yaw, pitch, roll) {
    const halfPitch = pitch * 0.5;
    const halfYaw = yaw * 0.5;
    const halfRoll = roll * 0.5;
    const c1 = Math.cos(halfPitch);
    const c2 = Math.cos(halfYaw);
    const c3 = Math.cos(halfRoll);
    const s1 = Math.sin(halfPitch);
    const s2 = Math.sin(halfYaw);
    const s3 = Math.sin(halfRoll);
    return create(c2 * s1 * c3 + s2 * c1 * s3, s2 * c1 * c3 - c2 * s1 * s3, c2 * c1 * s3 - s2 * s1 * c3, c2 * c1 * c3 + s2 * s1 * s3);
  }
  Quaternion3.fromRotationYawPitchRoll = fromRotationYawPitchRoll;
  function fromEulerDegrees(x, y, z) {
    return fromRotationYawPitchRoll(y * DEG2RAD, x * DEG2RAD, z * DEG2RAD);
  }
  Quaternion3.fromEulerDegrees = fromEulerDegrees;
  function length2(q2) {
    return Math.sqrt(lengthSquared(q2));
  }
  Quaternion3.length = length2;
  function lengthSquared(q2) {
    return q2.x * q2.x + q2.y * q2.y + q2.z * q2.z + q2.w * q2.w;
  }
  Quaternion3.lengthSquared = lengthSquared;
  function dot(left, right) {
    return left.x * right.x + left.y * right.y + left.z * right.z + left.w * right.w;
  }
  Quaternion3.dot = dot;
  function angle(quat1, quat2) {
    const dotVal = dot(quat1, quat2);
    return Math.acos(Math.min(Math.abs(dotVal), 1)) * 2 * RAD2DEG;
  }
  Quaternion3.angle = angle;
  function rotateTowards(from, to, maxDegreesDelta) {
    const num = angle(from, to);
    if (num === 0) {
      return to;
    }
    const t = Math.min(1, maxDegreesDelta / num);
    return slerp(from, to, t);
  }
  Quaternion3.rotateTowards = rotateTowards;
  function lookRotation(forward, up = { x: 0, y: 1, z: 0 }) {
    const forwardNew = Vector3.normalize(forward);
    const right = Vector3.normalize(Vector3.cross(up, forwardNew));
    const upNew = Vector3.cross(forwardNew, right);
    const m00 = right.x;
    const m01 = right.y;
    const m02 = right.z;
    const m10 = upNew.x;
    const m11 = upNew.y;
    const m12 = upNew.z;
    const m20 = forwardNew.x;
    const m21 = forwardNew.y;
    const m22 = forwardNew.z;
    const num8 = m00 + m11 + m22;
    const quaternion = create();
    if (num8 > 0) {
      let num = Math.sqrt(num8 + 1);
      quaternion.w = num * 0.5;
      num = 0.5 / num;
      quaternion.x = (m12 - m21) * num;
      quaternion.y = (m20 - m02) * num;
      quaternion.z = (m01 - m10) * num;
      return quaternion;
    }
    if (m00 >= m11 && m00 >= m22) {
      const num7 = Math.sqrt(1 + m00 - m11 - m22);
      const num4 = 0.5 / num7;
      quaternion.x = 0.5 * num7;
      quaternion.y = (m01 + m10) * num4;
      quaternion.z = (m02 + m20) * num4;
      quaternion.w = (m12 - m21) * num4;
      return quaternion;
    }
    if (m11 > m22) {
      const num6 = Math.sqrt(1 + m11 - m00 - m22);
      const num3 = 0.5 / num6;
      quaternion.x = (m10 + m01) * num3;
      quaternion.y = 0.5 * num6;
      quaternion.z = (m21 + m12) * num3;
      quaternion.w = (m20 - m02) * num3;
      return quaternion;
    }
    const num5 = Math.sqrt(1 + m22 - m00 - m11);
    const num2 = 0.5 / num5;
    quaternion.x = (m20 + m02) * num2;
    quaternion.y = (m21 + m12) * num2;
    quaternion.z = 0.5 * num5;
    quaternion.w = (m01 - m10) * num2;
    return quaternion;
  }
  Quaternion3.lookRotation = lookRotation;
  function normalize(q2) {
    const qLength = 1 / length2(q2);
    return create(q2.x * qLength, q2.y * qLength, q2.z * qLength, q2.w * qLength);
  }
  Quaternion3.normalize = normalize;
  function fromToRotation(from, to, up = Vector3.Up()) {
    const v0 = Vector3.normalize(from);
    const v1 = Vector3.normalize(to);
    const a = Vector3.cross(v0, v1);
    const w2 = Math.sqrt(Vector3.lengthSquared(v0) * Vector3.lengthSquared(v1)) + Vector3.dot(v0, v1);
    if (Vector3.lengthSquared(a) < 1e-4) {
      return Math.abs(w2) < 1e-4 ? normalize(create(up.x, up.y, up.z, 0)) : Identity();
    } else {
      return normalize(create(a.x, a.y, a.z, w2));
    }
  }
  Quaternion3.fromToRotation = fromToRotation;
  function Identity() {
    return create(0, 0, 0, 1);
  }
  Quaternion3.Identity = Identity;
  function toEulerAngles(q2) {
    const out = Vector3.create();
    const unit = q2.x * q2.x + q2.y * q2.y + q2.z * q2.z + q2.w * q2.w;
    const test = q2.x * q2.w - q2.y * q2.z;
    if (test > 0.4995 * unit) {
      out.x = Math.PI / 2;
      out.y = 2 * Math.atan2(q2.y, q2.x);
      out.z = 0;
    } else if (test < -0.4995 * unit) {
      out.x = -Math.PI / 2;
      out.y = -2 * Math.atan2(q2.y, q2.x);
      out.z = 0;
    } else {
      out.x = Math.asin(2 * (q2.w * q2.x - q2.y * q2.z));
      out.y = Math.atan2(2 * q2.w * q2.y + 2 * q2.z * q2.x, 1 - 2 * (q2.x * q2.x + q2.y * q2.y));
      out.z = Math.atan2(2 * q2.w * q2.z + 2 * q2.x * q2.y, 1 - 2 * (q2.z * q2.z + q2.x * q2.x));
    }
    out.x *= RAD2DEG;
    out.y *= RAD2DEG;
    out.z *= RAD2DEG;
    out.x = Scalar.repeat(out.x, 360);
    out.y = Scalar.repeat(out.y, 360);
    out.z = Scalar.repeat(out.z, 360);
    return out;
  }
  Quaternion3.toEulerAngles = toEulerAngles;
  function fromRotationYawPitchRollToRef(yaw, pitch, roll, result) {
    const halfPitch = pitch * 0.5;
    const halfYaw = yaw * 0.5;
    const halfRoll = roll * 0.5;
    const c1 = Math.cos(halfPitch);
    const c2 = Math.cos(halfYaw);
    const c3 = Math.cos(halfRoll);
    const s1 = Math.sin(halfPitch);
    const s2 = Math.sin(halfYaw);
    const s3 = Math.sin(halfRoll);
    result.x = c2 * s1 * c3 + s2 * c1 * s3;
    result.y = s2 * c1 * c3 - c2 * s1 * s3;
    result.z = c2 * c1 * s3 - s2 * s1 * c3;
    result.w = c2 * c1 * c3 + s2 * s1 * s3;
  }
  Quaternion3.fromRotationYawPitchRollToRef = fromRotationYawPitchRollToRef;
  function fromRotationMatrixToRef(matrix, result) {
    const data = matrix._m;
    const m11 = data[0], m12 = data[4], m13 = data[8];
    const m21 = data[1], m22 = data[5], m23 = data[9];
    const m31 = data[2], m32 = data[6], m33 = data[10];
    const trace = m11 + m22 + m33;
    let s;
    if (trace > 0) {
      s = 0.5 / Math.sqrt(trace + 1);
      result.w = 0.25 / s;
      result.x = (m32 - m23) * s;
      result.y = (m13 - m31) * s;
      result.z = (m21 - m12) * s;
    } else if (m11 > m22 && m11 > m33) {
      s = 2 * Math.sqrt(1 + m11 - m22 - m33);
      result.w = (m32 - m23) / s;
      result.x = 0.25 * s;
      result.y = (m12 + m21) / s;
      result.z = (m13 + m31) / s;
    } else if (m22 > m33) {
      s = 2 * Math.sqrt(1 + m22 - m11 - m33);
      result.w = (m13 - m31) / s;
      result.x = (m12 + m21) / s;
      result.y = 0.25 * s;
      result.z = (m23 + m32) / s;
    } else {
      s = 2 * Math.sqrt(1 + m33 - m11 - m22);
      result.w = (m21 - m12) / s;
      result.x = (m13 + m31) / s;
      result.y = (m23 + m32) / s;
      result.z = 0.25 * s;
    }
  }
  Quaternion3.fromRotationMatrixToRef = fromRotationMatrixToRef;
  function slerp(left, right, amount) {
    const result = Quaternion3.Identity();
    Quaternion3.slerpToRef(left, right, amount, result);
    return result;
  }
  Quaternion3.slerp = slerp;
  function slerpToRef(left, right, amount, result) {
    let num2;
    let num3;
    let num4 = left.x * right.x + left.y * right.y + left.z * right.z + left.w * right.w;
    let flag = false;
    if (num4 < 0) {
      flag = true;
      num4 = -num4;
    }
    if (num4 > 0.999999) {
      num3 = 1 - amount;
      num2 = flag ? -amount : amount;
    } else {
      const num5 = Math.acos(num4);
      const num6 = 1 / Math.sin(num5);
      num3 = Math.sin((1 - amount) * num5) * num6;
      num2 = flag ? -Math.sin(amount * num5) * num6 : Math.sin(amount * num5) * num6;
    }
    result.x = num3 * left.x + num2 * right.x;
    result.y = num3 * left.y + num2 * right.y;
    result.z = num3 * left.z + num2 * right.z;
    result.w = num3 * left.w + num2 * right.w;
  }
  Quaternion3.slerpToRef = slerpToRef;
  function multiply2(self2, q1) {
    const result = create(0, 0, 0, 1);
    multiplyToRef(self2, q1, result);
    return result;
  }
  Quaternion3.multiply = multiply2;
  function multiplyToRef(self2, q1, result) {
    result.x = self2.x * q1.w + self2.y * q1.z - self2.z * q1.y + self2.w * q1.x;
    result.y = -self2.x * q1.z + self2.y * q1.w + self2.z * q1.x + self2.w * q1.y;
    result.z = self2.x * q1.y - self2.y * q1.x + self2.z * q1.w + self2.w * q1.z;
    result.w = -self2.x * q1.x - self2.y * q1.y - self2.z * q1.z + self2.w * q1.w;
  }
  Quaternion3.multiplyToRef = multiplyToRef;
  function fromAngleAxis(degrees, axis) {
    if (Vector3.lengthSquared(axis) === 0) {
      return Quaternion3.Identity();
    }
    const result = Identity();
    let radians = degrees * DEG2RAD;
    radians *= 0.5;
    const a2 = Vector3.normalize(axis);
    Vector3.scaleToRef(a2, Math.sin(radians), a2);
    result.x = a2.x;
    result.y = a2.y;
    result.z = a2.z;
    result.w = Math.cos(radians);
    return normalize(result);
  }
  Quaternion3.fromAngleAxis = fromAngleAxis;
  function fromAxisToRotationQuaternion(axis1, axis2, axis3) {
    const quat = Quaternion3.create(0, 0, 0, 0);
    fromAxisToRotationQuaternionToRef(axis1, axis2, axis3, quat);
    return quat;
  }
  Quaternion3.fromAxisToRotationQuaternion = fromAxisToRotationQuaternion;
  function fromAxisToRotationQuaternionToRef(axis1, axis2, axis3, ref) {
    const rotMat = Matrix.create();
    Matrix.fromXYZAxesToRef(Vector3.normalize(axis1), Vector3.normalize(axis2), Vector3.normalize(axis3), rotMat);
    Quaternion3.fromRotationMatrixToRef(rotMat, ref);
  }
  Quaternion3.fromAxisToRotationQuaternionToRef = fromAxisToRotationQuaternionToRef;
  function Zero() {
    return create(0, 0, 0, 0);
  }
  Quaternion3.Zero = Zero;
  function fromLookAt(position, target, worldUp = Vector3.Up()) {
    const result = Quaternion3.Identity();
    fromLookAtToRef(position, target, worldUp, result);
    return result;
  }
  Quaternion3.fromLookAt = fromLookAt;
  function fromLookAtToRef(position, target, worldUp = Vector3.Up(), result) {
    const m = Matrix.Identity();
    Matrix.lookAtLHToRef(position, target, worldUp, m);
    Matrix.invertToRef(m, m);
    Quaternion3.fromRotationMatrixToRef(m, result);
  }
  Quaternion3.fromLookAtToRef = fromLookAtToRef;
})(Quaternion || (Quaternion = {}));

// node_modules/@dcl/ecs-math/dist/Vector2.js
var Vector2;
(function(Vector23) {
  function create(x = 0, y = 0) {
    return { x, y };
  }
  Vector23.create = create;
  function Zero() {
    return create(0, 0);
  }
  Vector23.Zero = Zero;
  function One() {
    return create(1, 1);
  }
  Vector23.One = One;
})(Vector2 || (Vector2 = {}));

// node_modules/@dcl/ecs-math/dist/Color4.js
var Color4;
(function(Color43) {
  function create(r = 0, g = 0, b = 0, a = 1) {
    return { r, g, b, a };
  }
  Color43.create = create;
  function fromHexString(hex) {
    if (hex.substring(0, 1) !== "#" || hex.length !== 7 && hex.length !== 9) {
      return create(0, 0, 0, 1);
    }
    const r = parseInt(hex.substring(1, 3), 16);
    const g = parseInt(hex.substring(3, 5), 16);
    const b = parseInt(hex.substring(5, 7), 16);
    const aStr = hex.substring(7, 9);
    const a = aStr ? parseInt(aStr, 16) : 255;
    return Color43.fromInts(r, g, b, a);
  }
  Color43.fromHexString = fromHexString;
  function lerp(left, right, amount) {
    const result = create(0, 0, 0, 0);
    Color43.lerpToRef(left, right, amount, result);
    return result;
  }
  Color43.lerp = lerp;
  function lerpToRef(left, right, amount, result) {
    result.r = left.r + (right.r - left.r) * amount;
    result.g = left.g + (right.g - left.g) * amount;
    result.b = left.b + (right.b - left.b) * amount;
    result.a = left.a + (right.a - left.a) * amount;
  }
  Color43.lerpToRef = lerpToRef;
  function Red() {
    return create(1, 0, 0, 1);
  }
  Color43.Red = Red;
  function Green() {
    return create(0, 1, 0, 1);
  }
  Color43.Green = Green;
  function Blue() {
    return create(0, 0, 1, 1);
  }
  Color43.Blue = Blue;
  function Black() {
    return create(0, 0, 0, 1);
  }
  Color43.Black = Black;
  function White() {
    return create(1, 1, 1, 1);
  }
  Color43.White = White;
  function Purple() {
    return create(0.5, 0, 0.5, 1);
  }
  Color43.Purple = Purple;
  function Magenta() {
    return create(1, 0, 1, 1);
  }
  Color43.Magenta = Magenta;
  function Yellow() {
    return create(1, 1, 0, 1);
  }
  Color43.Yellow = Yellow;
  function Gray() {
    return create(0.5, 0.5, 0.5, 1);
  }
  Color43.Gray = Gray;
  function Teal() {
    return create(0, 1, 1, 1);
  }
  Color43.Teal = Teal;
  function Clear() {
    return create(0, 0, 0, 0);
  }
  Color43.Clear = Clear;
  function fromColor3(color3, alpha = 1) {
    return create(color3.r, color3.g, color3.b, alpha);
  }
  Color43.fromColor3 = fromColor3;
  function fromArray(array, offset = 0) {
    return create(array[offset], array[offset + 1], array[offset + 2], array[offset + 3]);
  }
  Color43.fromArray = fromArray;
  function fromInts(r, g, b, a) {
    return create(r / 255, g / 255, b / 255, a / 255);
  }
  Color43.fromInts = fromInts;
  function checkColors4(colors, count) {
    if (colors.length === count * 3) {
      const colors4 = [];
      for (let index = 0; index < colors.length; index += 3) {
        const newIndex = index / 3 * 4;
        colors4[newIndex] = colors[index];
        colors4[newIndex + 1] = colors[index + 1];
        colors4[newIndex + 2] = colors[index + 2];
        colors4[newIndex + 3] = 1;
      }
      return colors4;
    }
    return colors;
  }
  Color43.checkColors4 = checkColors4;
  function addToRef(a, b, ref) {
    ref.r = a.r + b.r;
    ref.g = a.g + b.g;
    ref.b = a.b + b.b;
    ref.a = a.a + b.a;
  }
  Color43.addToRef = addToRef;
  function toArray(value, array, index = 0) {
    array[index] = value.r;
    array[index + 1] = value.g;
    array[index + 2] = value.b;
    array[index + 3] = value.a;
  }
  Color43.toArray = toArray;
  function add2(value, right) {
    const ret = Clear();
    addToRef(value, right, ret);
    return ret;
  }
  Color43.add = add2;
  function subtract2(value, right) {
    const ret = Clear();
    subtractToRef(value, right, ret);
    return ret;
  }
  Color43.subtract = subtract2;
  function subtractToRef(a, b, result) {
    result.r = a.r - b.r;
    result.g = a.g - b.g;
    result.b = a.b - b.b;
    result.a = a.a - b.a;
  }
  Color43.subtractToRef = subtractToRef;
  function scale(value, scale2) {
    return create(value.r * scale2, value.g * scale2, value.b * scale2, value.a * scale2);
  }
  Color43.scale = scale;
  function scaleToRef(value, scale2, result) {
    result.r = value.r * scale2;
    result.g = value.g * scale2;
    result.b = value.b * scale2;
    result.a = value.a * scale2;
  }
  Color43.scaleToRef = scaleToRef;
  function scaleAndAddToRef(value, scale2, result) {
    result.r += value.r * scale2;
    result.g += value.g * scale2;
    result.b += value.b * scale2;
    result.a += value.a * scale2;
  }
  Color43.scaleAndAddToRef = scaleAndAddToRef;
  function clampToRef(value, min = 0, max = 1, result) {
    result.r = Scalar.clamp(value.r, min, max);
    result.g = Scalar.clamp(value.g, min, max);
    result.b = Scalar.clamp(value.b, min, max);
    result.a = Scalar.clamp(value.a, min, max);
  }
  Color43.clampToRef = clampToRef;
  function multiply2(value, color) {
    return create(value.r * color.r, value.g * color.g, value.b * color.b, value.a * color.a);
  }
  Color43.multiply = multiply2;
  function multiplyToRef(value, color, result) {
    result.r = value.r * color.r;
    result.g = value.g * color.g;
    result.b = value.b * color.b;
    result.a = value.a * color.a;
  }
  Color43.multiplyToRef = multiplyToRef;
  function toString2(value) {
    return "{R: " + value.r + " G:" + value.g + " B:" + value.b + " A:" + value.a + "}";
  }
  Color43.toString = toString2;
  function getHashCode(value) {
    let hash2 = value.r || 0;
    hash2 = hash2 * 397 ^ (value.g || 0);
    hash2 = hash2 * 397 ^ (value.b || 0);
    hash2 = hash2 * 397 ^ (value.a || 0);
    return hash2;
  }
  Color43.getHashCode = getHashCode;
  function clone(value) {
    return create(value.r, value.g, value.b, value.a);
  }
  Color43.clone = clone;
  function copyFrom(source, dest) {
    dest.r = source.r;
    dest.g = source.g;
    dest.b = source.b;
    dest.a = source.a;
  }
  Color43.copyFrom = copyFrom;
  function copyFromFloats(r, g, b, a, dest) {
    dest.r = r;
    dest.g = g;
    dest.b = b;
    dest.a = a;
  }
  Color43.copyFromFloats = copyFromFloats;
  function set(r, g, b, a, dest) {
    dest.r = r;
    dest.g = g;
    dest.b = b;
    dest.a = a;
  }
  Color43.set = set;
  function toHexString(value) {
    const intR = value.r * 255 | 0;
    const intG = value.g * 255 | 0;
    const intB = value.b * 255 | 0;
    const intA = value.a * 255 | 0;
    return "#" + Scalar.toHex(intR) + Scalar.toHex(intG) + Scalar.toHex(intB) + Scalar.toHex(intA);
  }
  Color43.toHexString = toHexString;
  function toLinearSpace(value) {
    const convertedColor = create();
    toLinearSpaceToRef(value, convertedColor);
    return convertedColor;
  }
  Color43.toLinearSpace = toLinearSpace;
  function toLinearSpaceToRef(value, ref) {
    ref.r = Math.pow(value.r, ToLinearSpace);
    ref.g = Math.pow(value.g, ToLinearSpace);
    ref.b = Math.pow(value.b, ToLinearSpace);
    ref.a = value.a;
  }
  Color43.toLinearSpaceToRef = toLinearSpaceToRef;
  function toGammaSpace(value) {
    const convertedColor = create();
    toGammaSpaceToRef(value, convertedColor);
    return convertedColor;
  }
  Color43.toGammaSpace = toGammaSpace;
  function toGammaSpaceToRef(value, convertedColor) {
    convertedColor.r = Math.pow(value.r, ToGammaSpace);
    convertedColor.g = Math.pow(value.g, ToGammaSpace);
    convertedColor.b = Math.pow(value.b, ToGammaSpace);
    convertedColor.a = value.a;
  }
  Color43.toGammaSpaceToRef = toGammaSpaceToRef;
})(Color4 || (Color4 = {}));

// node_modules/@dcl/ecs-math/dist/Color3.js
var Color3;
(function(Color33) {
  function create(r = 0, g = 0, b = 0) {
    return { r, g, b };
  }
  Color33.create = create;
  function fromHexString(hex) {
    if (hex.substring(0, 1) !== "#" || hex.length !== 7) {
      return create(0, 0, 0);
    }
    const r = parseInt(hex.substring(1, 3), 16);
    const g = parseInt(hex.substring(3, 5), 16);
    const b = parseInt(hex.substring(5, 7), 16);
    return fromInts(r, g, b);
  }
  Color33.fromHexString = fromHexString;
  function fromArray(array, offset = 0) {
    return create(array[offset], array[offset + 1], array[offset + 2]);
  }
  Color33.fromArray = fromArray;
  function fromInts(r, g, b) {
    return create(r / 255, g / 255, b / 255);
  }
  Color33.fromInts = fromInts;
  function lerp(start2, end, amount) {
    const result = create(0, 0, 0);
    Color33.lerpToRef(start2, end, amount, result);
    return result;
  }
  Color33.lerp = lerp;
  function lerpToRef(left, right, amount, result) {
    result.r = left.r + (right.r - left.r) * amount;
    result.g = left.g + (right.g - left.g) * amount;
    result.b = left.b + (right.b - left.b) * amount;
  }
  Color33.lerpToRef = lerpToRef;
  function Red() {
    return create(1, 0, 0);
  }
  Color33.Red = Red;
  function Green() {
    return create(0, 1, 0);
  }
  Color33.Green = Green;
  function Blue() {
    return create(0, 0, 1);
  }
  Color33.Blue = Blue;
  function Black() {
    return create(0, 0, 0);
  }
  Color33.Black = Black;
  function White() {
    return create(1, 1, 1);
  }
  Color33.White = White;
  function Purple() {
    return create(0.5, 0, 0.5);
  }
  Color33.Purple = Purple;
  function Magenta() {
    return create(1, 0, 1);
  }
  Color33.Magenta = Magenta;
  function Yellow() {
    return create(1, 1, 0);
  }
  Color33.Yellow = Yellow;
  function Gray() {
    return create(0.5, 0.5, 0.5);
  }
  Color33.Gray = Gray;
  function Teal() {
    return create(0, 1, 1);
  }
  Color33.Teal = Teal;
  function Random() {
    return create(Math.random(), Math.random(), Math.random());
  }
  Color33.Random = Random;
  function toString2(value) {
    return "{R: " + value.r + " G:" + value.g + " B:" + value.b + "}";
  }
  Color33.toString = toString2;
  function getHashCode(value) {
    let hash2 = value.r || 0;
    hash2 = hash2 * 397 ^ (value.g || 0);
    hash2 = hash2 * 397 ^ (value.b || 0);
    return hash2;
  }
  Color33.getHashCode = getHashCode;
  function toArray(value, array, index = 0) {
    array[index] = value.r;
    array[index + 1] = value.g;
    array[index + 2] = value.b;
  }
  Color33.toArray = toArray;
  function toColor4(value, alpha = 1) {
    return Color4.create(value.r, value.g, value.b, alpha);
  }
  Color33.toColor4 = toColor4;
  function asArray(value) {
    const result = new Array();
    toArray(value, result, 0);
    return result;
  }
  Color33.asArray = asArray;
  function toLuminance(value) {
    return value.r * 0.3 + value.g * 0.59 + value.b * 0.11;
  }
  Color33.toLuminance = toLuminance;
  function multiply2(value, otherColor) {
    return create(value.r * otherColor.r, value.g * otherColor.g, value.b * otherColor.b);
  }
  Color33.multiply = multiply2;
  function multiplyToRef(value, otherColor, result) {
    result.r = value.r * otherColor.r;
    result.g = value.g * otherColor.g;
    result.b = value.b * otherColor.b;
  }
  Color33.multiplyToRef = multiplyToRef;
  function equals2(value, otherColor) {
    return otherColor && value.r === otherColor.r && value.g === otherColor.g && value.b === otherColor.b;
  }
  Color33.equals = equals2;
  function equalsFloats(value, r, g, b) {
    return value.r === r && value.g === g && value.b === b;
  }
  Color33.equalsFloats = equalsFloats;
  function scale(value, scale2) {
    return create(value.r * scale2, value.g * scale2, value.b * scale2);
  }
  Color33.scale = scale;
  function scaleToRef(value, scale2, result) {
    result.r = value.r * scale2;
    result.g = value.g * scale2;
    result.b = value.b * scale2;
  }
  Color33.scaleToRef = scaleToRef;
  function scaleAndAddToRef(value, scale2, result) {
    result.r += value.r * scale2;
    result.g += value.g * scale2;
    result.b += value.b * scale2;
  }
  Color33.scaleAndAddToRef = scaleAndAddToRef;
  function clampToRef(value, min = 0, max = 1, result) {
    result.r = Scalar.clamp(value.r, min, max);
    result.g = Scalar.clamp(value.g, min, max);
    result.b = Scalar.clamp(value.b, min, max);
  }
  Color33.clampToRef = clampToRef;
  function clamp(value, min = 0, max = 1) {
    const result = Color33.Black();
    clampToRef(value, min, max, result);
    return result;
  }
  Color33.clamp = clamp;
  function add2(value, otherColor) {
    return create(value.r + otherColor.r, value.g + otherColor.g, value.b + otherColor.b);
  }
  Color33.add = add2;
  function addToRef(value, otherColor, result) {
    result.r = value.r + otherColor.r;
    result.g = value.g + otherColor.g;
    result.b = value.b + otherColor.b;
  }
  Color33.addToRef = addToRef;
  function subtract2(value, otherColor) {
    return create(value.r - otherColor.r, value.g - otherColor.g, value.b - otherColor.b);
  }
  Color33.subtract = subtract2;
  function subtractToRef(value, otherColor, result) {
    result.r = value.r - otherColor.r;
    result.g = value.g - otherColor.g;
    result.b = value.b - otherColor.b;
  }
  Color33.subtractToRef = subtractToRef;
  function clone(value) {
    return create(value.r, value.g, value.b);
  }
  Color33.clone = clone;
  function copyFrom(source, dest) {
    dest.r = source.r;
    dest.g = source.g;
    dest.b = source.b;
  }
  Color33.copyFrom = copyFrom;
  function set(dest, r, g, b) {
    dest.r = r;
    dest.g = g;
    dest.b = b;
  }
  Color33.set = set;
  function toHexString(value) {
    const intR = value.r * 255 | 0;
    const intG = value.g * 255 | 0;
    const intB = value.b * 255 | 0;
    return "#" + Scalar.toHex(intR) + Scalar.toHex(intG) + Scalar.toHex(intB);
  }
  Color33.toHexString = toHexString;
  function toLinearSpace(value) {
    const convertedColor = create();
    toLinearSpaceToRef(value, convertedColor);
    return convertedColor;
  }
  Color33.toLinearSpace = toLinearSpace;
  function toLinearSpaceToRef(value, convertedColor) {
    convertedColor.r = Math.pow(value.r, ToLinearSpace);
    convertedColor.g = Math.pow(value.g, ToLinearSpace);
    convertedColor.b = Math.pow(value.b, ToLinearSpace);
  }
  Color33.toLinearSpaceToRef = toLinearSpaceToRef;
  function toGammaSpace(value) {
    const convertedColor = create();
    toGammaSpaceToRef(value, convertedColor);
    return convertedColor;
  }
  Color33.toGammaSpace = toGammaSpace;
  function toGammaSpaceToRef(value, convertedColor) {
    convertedColor.r = Math.pow(value.r, ToGammaSpace);
    convertedColor.g = Math.pow(value.g, ToGammaSpace);
    convertedColor.b = Math.pow(value.b, ToGammaSpace);
  }
  Color33.toGammaSpaceToRef = toGammaSpaceToRef;
})(Color3 || (Color3 = {}));

// src/client/water.ts
var import_platform = __toESM(require_dcl_stub_target());

// src/client/waterLook.ts
var WATER_COLOR = { r: 0.2, g: 0.4, b: 0.74, a: 1 };
var WATER_FLOOR_COLOR = { r: 0.624, g: 0.804, b: 0.765, a: 1 };
var WATER_SURFACE = {
  /** Side of the baked square / diameter of the baked disk (m), fitting the 48-parcel = 768 m scene; water.ts rescales if parcels changes. */
  meshSizeM: 768,
  /** Disk rim stops this far inside the scene edge (m) at the four points where it touches the square's sides. */
  edgeInsetM: 0.5,
  color: WATER_COLOR,
  floorColor: WATER_FLOOR_COLOR,
  metallic: 0,
  roughness: 0.48,
  specular: 0.4,
  gloss: true,
  glossRoughness: 0.3,
  glossSpecular: 0.9,
  glossReflectivity: { r: 0.55, g: 0.72, b: 0.86 },
  /** Opaque so the surface writes depth (an alpha-blended 768 m plane sorts by its centre and tints things drawn over it). */
  clear: false,
  clearAlpha: 0.88,
  /** Half peak-to-trough (m). Baked into the GLB. */
  amplitudeM: 0.1,
  /** Seconds for one clip cycle. Animator speed = clipS / periodS. */
  periodS: 10,
  clipS: 10,
  /** Desktop radial / ring step (m): ~10 m keeps the disk near the old square's triangle count (~18k). */
  stepM: 10,
  /** Mobile radial / ring step (m): ~20 m keeps the lite disk near the old lite square (~4.6k triangles). */
  liteStepM: 20,
  /** Amplitude eases to 0 over this many metres at the disk rim. */
  fadeM: 16,
  trains: [
    { wavelengthM: 22, weight: 0.62, dirDeg: 18, phase: 0.4 },
    { wavelengthM: 14, weight: 0.38, dirDeg: 55, phase: 1.7 }
  ],
  meshSrc: "assets/models/water-waves.glb",
  meshLiteSrc: "assets/models/water-waves-lite.glb",
  /** Square grid step (m): 96 x 96 cells = 18.4k triangles. */
  squareStepM: 8,
  /** Square lite grid step (m): 48 x 48 cells = 4.6k triangles. */
  squareLiteStepM: 16,
  squareMeshSrc: "assets/models/water-waves-square.glb",
  squareMeshLiteSrc: "assets/models/water-waves-square-lite.glb",
  softNormalSrc: "assets/textures/water-soft-normal.png",
  albedoSrc: "assets/textures/water-white.png",
  /** Metres per normal-map repeat. Baked into TEXCOORD (Flagtag value, so the texture density matches). */
  softNormalTileM: 18,
  softNormalDirX: 1,
  softNormalDirZ: 0.25,
  /** UV repeats per second. */
  softNormalSpeed: 0.02
};
function waveParts(trains = WATER_SURFACE.trains) {
  return trains.map((t) => {
    const rad = t.dirDeg * Math.PI / 180;
    return { k: Math.PI * 2 / t.wavelengthM, dx: Math.cos(rad), dz: Math.sin(rad), weight: t.weight, phase: t.phase };
  });
}
var WAVE_PARTS = waveParts();
function waveSum(parts, x, z, ang) {
  let y = 0;
  for (const part of parts) {
    const theta = part.k * (x * part.dx + z * part.dz) + part.phase + ang;
    y += part.weight * Math.sin(theta);
  }
  return y;
}
function sampleWaveNorm(parts = WAVE_PARTS, extent = 80, step = 4) {
  let hi = -Infinity;
  let lo = Infinity;
  for (let z = -extent; z <= extent; z += step) {
    for (let x = -extent; x <= extent; x += step) {
      for (let a = 0; a < 24; a++) {
        const y = waveSum(parts, x, z, a / 24 * Math.PI * 2);
        if (y > hi) hi = y;
        if (y < lo) lo = y;
      }
    }
  }
  return Math.max(hi, -lo, 1e-6);
}
var WAVE_NORM = sampleWaveNorm();

// src/client/water.ts
var DRAIN_SOUND_SRC = "assets/sounds/waterrise.mp3";
var DRAIN_SOUND_VOLUME = 1;
var GRIND_SOUND_SRC = "assets/sounds/obelisk.mp3";
var GRIND_SOUND_VOLUME = 0.7;
var seaRoot = 0;
var surfaceY = 0;
var baseY = 0;
var surfaceEnts = [];
var levelVersion = 0;
function getWaterLevel() {
  return built ? surfaceY : CONFIG.water.y;
}
function setWaterLevel(y) {
  if (!CONFIG.water.enabled) return;
  const wasDrained = drainOffset !== 0 || drainTo !== 0 || drainActive;
  drainOffset = 0;
  drainFrom = 0;
  drainTo = 0;
  drainT = 0;
  drainDur = 0;
  drainActive = false;
  drainWanted = false;
  drainStage = 0;
  setDrainSound(false);
  loopDelayLeft = -1;
  stopGrindSound();
  baseY = y;
  if (Math.abs(y - surfaceY) < 1e-4 && !wasDrained) return;
  surfaceY = y;
  levelVersion++;
  const move = seaRoot ? surfaceEnts.filter((e) => e === seaRoot) : surfaceEnts;
  for (const e of move) {
    const t = import_ecs.Transform.getMutableOrNull(e);
    if (t) t.position.y = y;
  }
  console.log("[Water] surface moved to y=" + y.toFixed(2));
}
var drainOffset = 0;
var drainFrom = 0;
var drainTo = 0;
var drainT = 0;
var drainDur = 0;
var drainActive = false;
var drainWanted = false;
var drainStage = 0;
var drainSoundEnt = null;
var drainSoundOn = false;
function setDrainSound(on) {
  if (!drainSoundEnt || on === drainSoundOn) return;
  drainSoundOn = on;
  import_ecs.AudioSource.createOrReplace(drainSoundEnt, {
    audioClipUrl: DRAIN_SOUND_SRC,
    playing: on,
    loop: true,
    volume: DRAIN_SOUND_VOLUME,
    global: true,
    currentTime: 0
  });
  console.log("[Water] drain sound " + (on ? "start (volume " + DRAIN_SOUND_VOLUME + ")" : "stop"));
}
var grindSoundEnt = null;
var loopDelayLeft = -1;
function stopGrindSound() {
  if (!grindSoundEnt) return;
  const a = import_ecs.AudioSource.getOrNull(grindSoundEnt);
  if (!a || !a.playing) return;
  import_ecs.AudioSource.createOrReplace(grindSoundEnt, {
    audioClipUrl: GRIND_SOUND_SRC,
    playing: false,
    loop: false,
    volume: GRIND_SOUND_VOLUME,
    global: true,
    currentTime: 0
  });
  console.log("[Water] obelisk grind stop");
}
var HIDDEN = Vector3.create(0, -200, 0);
var built = false;

// src/client/lilypads.ts
var import_ecs2 = __toESM(require_dcl_stub_target());
var FOOTPRINTS = { "tile32-cross": [[0, 64, 0, 64], [0, 64, 0, 64], [0, 64, 0, 64], [0, 64, 0, 64], [0, 64, 0, 64], [0, 64, 0, 64], [0, 64, 0, 64], [0, 64, 0, 64], [0, 64, 0, 64], [3.8, 60.2, 3.8, 60.2], [7.5, 56.5, 7.5, 56.5], [9.9, 54.1, 9.9, 54.1], [11.7, 52.3, 11.7, 52.3], [13, 51, 13, 51], [14.3, 49.7, 14.3, 49.7], [15.6, 48.4, 15.6, 48.4], [16.4, 47.6, 16.4, 47.6], [17.1, 46.9, 17.1, 46.9], [17.9, 46.1, 17.9, 46.1], [18.7, 45.3, 18.7, 45.3], [19.3, 44.7, 19.3, 44.7], [19.7, 44.3, 19.7, 44.3], [20.1, 43.9, 20.1, 43.9], [20.5, 43.5, 20.5, 43.5], [20.9, 43.1, 20.9, 43.1], [21.3, 42.7, 21.3, 42.7], [21.4, 42.6, 21.4, 42.6], [21.5, 42.5, 21.5, 42.5], [21.7, 42.3, 21.7, 42.3], [21.8, 42.2, 21.8, 42.2], [21.9, 42.1, 21.9, 42.1], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42]], "tile32-fork": [[0, 42, 0, 64], [0, 42, 0, 64], [0, 42, 0, 64], [0, 42, 0, 64], [0, 42, 0, 64], [0, 42, 0, 64], [0, 42, 0, 64], [0, 42, 0, 64], [0, 42, 0, 64], [3.8, 42, 3.8, 60.2], [7.5, 42, 7.5, 56.5], [9.9, 42, 9.9, 54.1], [11.7, 42, 11.7, 52.3], [13, 42, 13, 51], [14.3, 42, 14.3, 49.7], [15.6, 42, 15.6, 48.4], [16.4, 42, 16.4, 47.6], [17.1, 42, 17.1, 46.9], [17.9, 42, 17.9, 46.1], [18.7, 42, 18.7, 45.3], [19.3, 42, 19.3, 44.7], [19.7, 42, 19.7, 44.3], [20.1, 42, 20.1, 43.9], [20.5, 42, 20.5, 43.5], [20.9, 42, 20.9, 43.1], [21.3, 42, 21.3, 42.7], [21.4, 42, 21.4, 42.6], [21.5, 42, 21.5, 42.5], [21.7, 42, 21.7, 42.3], [21.8, 42, 21.8, 42.2], [21.9, 42, 21.9, 42.1], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42]], "tile32-ramp": [[22, 42, 0, 44.1], [22, 42, 0, 43.7], [22, 42, 0, 43.3], [22, 42, 0, 42.9], [22, 42, 0, 42.7], [22, 42, 0, 42.5], [22, 42, 0, 42.4], [22, 42, 0, 42.3], [22, 42, 0, 42.1], [22, 42, 3.8, 42], [22, 42, 7.5, 42], [22, 42, 9.9, 42], [22, 42, 11.7, 42], [22, 42, 13, 42], [22, 42, 14.3, 42], [22, 42, 15.6, 42], [22, 42, 16.4, 42], [22, 42, 17.1, 42], [22, 42, 17.9, 42], [22, 42, 18.7, 42], [22, 42, 19.3, 42], [22, 42, 19.7, 42], [22, 42, 20.1, 42], [22, 42, 20.5, 42], [22, 42, 20.9, 42], [22, 42, 21.3, 42], [22, 42, 21.4, 42], [22, 42, 21.5, 42], [22, 42, 21.7, 42], [22, 42, 21.8, 42], [22, 42, 21.9, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42]], "tile32-straight": [[22, 42, 0, 64], [22, 42, 0, 64], [22, 42, 0, 64], [22, 42, 0, 64], [22, 42, 0, 64], [22, 42, 0, 64], [22, 42, 0, 64], [22, 42, 0, 64], [22, 42, 0, 64], [22, 42, 3.8, 60.2], [22, 42, 7.5, 56.5], [22, 42, 9.9, 54.1], [22, 42, 11.7, 52.3], [22, 42, 13, 51], [22, 42, 14.3, 49.7], [22, 42, 15.6, 48.4], [22, 42, 16.4, 47.6], [22, 42, 17.1, 46.9], [22, 42, 17.9, 46.1], [22, 42, 18.7, 45.3], [22, 42, 19.3, 44.7], [22, 42, 19.7, 44.3], [22, 42, 20.1, 43.9], [22, 42, 20.5, 43.5], [22, 42, 20.9, 43.1], [22, 42, 21.3, 42.7], [22, 42, 21.4, 42.6], [22, 42, 21.5, 42.5], [22, 42, 21.7, 42.3], [22, 42, 21.8, 42.2], [22, 42, 21.9, 42.1], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42]], "tile32-transition-a-mirror": [[10, 42, 0, 74], [10, 42, 0, 74], [10, 42, 0, 74], [10, 42, 0, 74], [10, 42, 0, 74], [10, 42, 0, 74], [10, 42, 0, 74], [10, 42, 0, 74], [10, 42, 0, 74], [10, 42, 3.8, 74], [10, 42, 7.5, 74], [10, 42, 9.9, 74], [10, 42, 11.7, 74], [10, 42, 13, 74], [10, 42, 14.3, 74], [10, 42, 15.6, 74], [10, 42, 16.4, 74], [10, 42, 17.1, 74], [10, 42, 17.9, 74], [10, 42, 18.7, 74], [10, 42, 19.3, 74], [10, 42, 19.7, 74], [10, 42, 20.1, 74], [10, 42, 20.5, 74], [10, 42, 20.9, 74], [10, 42, 21.3, 74], [10, 42, 21.4, 74], [10, 42, 21.5, 74], [22, 42, 21.7, 42.3], [22, 42, 21.8, 42.2], [22, 42, 21.9, 42.1], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42]], "tile32-transition-a": [[22, 54, 0, 74], [22, 54, 0, 74], [22, 54, 0, 74], [22, 54, 0, 74], [22, 54, 0, 74], [22, 54, 0, 74], [22, 54, 0, 74], [22, 54, 0, 74], [22, 54, 0, 74], [22, 54, 3.8, 74], [22, 54, 7.5, 74], [22, 54, 9.9, 74], [22, 54, 11.7, 74], [22, 54, 13, 74], [22, 54, 14.3, 74], [22, 54, 15.6, 74], [22, 54, 16.4, 74], [22, 54, 17.1, 74], [22, 54, 17.9, 74], [22, 54, 18.7, 74], [22, 54, 19.3, 74], [22, 54, 19.7, 74], [22, 54, 20.1, 74], [22, 54, 20.5, 74], [22, 54, 20.9, 74], [22, 54, 21.3, 74], [22, 54, 21.4, 74], [22, 54, 21.5, 74], [22, 42, 21.7, 42.3], [22, 42, 21.8, 42.2], [22, 42, 21.9, 42.1], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42]], "tile32-transition-b": [[22, 42, 0, 54], [22, 42, 0, 54], [22, 42, 0, 54], [22, 42, 0, 54], [22, 42, 0, 54], [22, 42, 0, 55.7], [22, 42, 0, 59], [22, 42, 0, 62.3], [22, 42, 0, 64], [22, 42, 3.8, 60.2], [22, 42, 7.5, 56.5], [22, 42, 9.9, 54.1], [22, 42, 11.7, 52.3], [22, 42, 13, 51], [22, 42, 14.3, 49.7], [22, 42, 15.6, 48.4], [22, 42, 16.4, 47.6], [22, 42, 17.1, 46.9], [22, 42, 17.9, 46.1], [22, 42, 18.7, 45.3], [22, 42, 19.3, 44.7], [22, 42, 19.7, 44.3], [22, 42, 20.1, 43.9], [22, 42, 20.5, 43.5], [22, 42, 20.9, 43.1], [22, 42, 21.3, 42.7], [22, 42, 21.4, 42.6], [22, 42, 21.5, 42.5], [22, 42, 21.7, 42.3], [22, 42, 21.8, 42.2], [22, 42, 21.9, 42.1], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42]], "tile32-turn": [[22, 64, 22, 64], [22, 64, 22, 64], [22, 64, 22, 64], [22, 64, 22, 64], [22, 64, 22, 64], [22, 64, 22, 64], [22, 64, 22, 64], [22, 64, 22, 64], [22, 64, 22, 64], [22, 60.2, 22, 60.2], [22, 56.5, 22, 56.5], [22, 54.1, 22, 54.1], [22, 52.3, 22, 52.3], [22, 51, 22, 51], [22, 49.7, 22, 49.7], [22, 48.4, 22, 48.4], [22, 47.6, 22, 47.6], [22, 46.9, 22, 46.9], [22, 46.1, 22, 46.1], [22, 45.3, 22, 45.3], [22, 44.7, 22, 44.7], [22, 44.3, 22, 44.3], [22, 43.9, 22, 43.9], [22, 43.5, 22, 43.5], [22, 43.1, 22, 43.1], [22, 42.7, 22, 42.7], [22, 42.4, 22, 42.4], [22, 42.1, 22, 42.1], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42], [22, 42, 22, 42]] };
var obstacles = [];
var levelSeed = 0;
var levelVersion2 = 0;
function rotateLocal(x, z, r) {
  switch ((r % 4 + 4) % 4) {
    case 1:
      return [z, -x];
    case 2:
      return [-x, -z];
    case 3:
      return [-z, x];
    default:
      return [x, z];
  }
}
function modelKey(p) {
  const src = p.model ?? TILES[p.type].model;
  return src.split("/").pop().replace(/\.glb$/, "");
}
function footprintAtWater(p) {
  const table = FOOTPRINTS[modelKey(p)];
  if (!table) return null;
  const depth = p.y - getWaterLevel();
  const i = Math.max(0, Math.min(table.length - 1, Math.floor(depth)));
  const [lx0, lx1, lz0, lz1] = table[i];
  const [dx, dz] = ROT_OFFSET[p.r];
  const ox = p.x * CELL + dx + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0);
  const oz = p.z * CELL + dz + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0);
  const corners = [[lx0, lz0], [lx1, lz0], [lx0, lz1], [lx1, lz1]].map(([x, z]) => rotateLocal(x, z, p.r));
  const xs = corners.map((c) => c[0] + ox), zs = corners.map((c) => c[1] + oz);
  const gap = CONFIG.lilypads.pierGap;
  return { x0: Math.min(...xs) - gap, x1: Math.max(...xs) + gap, z0: Math.min(...zs) - gap, z1: Math.max(...zs) + gap };
}
function setLilypadLevel(tiles2, seed2) {
  obstacles = [];
  for (const p of tiles2) {
    const r = footprintAtWater(p);
    if (r) obstacles.push(r);
  }
  levelSeed = seed2;
  levelVersion2++;
}
function rng2(seed2) {
  let a = seed2 >>> 0;
  return () => {
    a = a + 1831565813 >>> 0;
    let t = a;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function sceneSize() {
  return CONFIG.parcels * 16;
}
function waterSize() {
  const s = CONFIG.water.size > 0 ? CONFIG.water.size : sceneSize();
  return Math.min(s, sceneSize());
}
function insideWater(x, z, r) {
  const S2 = sceneSize(), c = S2 / 2, half = waterSize() / 2;
  if (x - r < 0.5 || z - r < 0.5 || x + r > S2 - 0.5 || z + r > S2 - 0.5) return false;
  if (CONFIG.water.shape === "circle") return Math.hypot(x - c, z - c) + r <= half - 0.5;
  return Math.abs(x - c) + r <= half - 0.5 && Math.abs(z - c) + r <= half - 0.5;
}
function hitsPier(x, z, r) {
  for (const o of obstacles) {
    const cx = Math.max(o.x0, Math.min(x, o.x1)), cz = Math.max(o.z0, Math.min(z, o.z1));
    if ((x - cx) ** 2 + (z - cz) ** 2 < r * r) return true;
  }
  return false;
}
var REGION = 256;
var PAD_RADIUS = 0.41;
function planLilypads(seed2) {
  const L = CONFIG.lilypads;
  const rand2 = rng2(seed2 * 2654435761 + 777 >>> 0);
  const S2 = sceneSize();
  const dMin = Math.max(0.5, Math.min(L.diameterMin, L.diameterMax));
  const dMax = Math.max(dMin, L.diameterMin, L.diameterMax);
  const sMin = dMin / (2 * PAD_RADIUS);
  const sMax = dMax / (2 * PAD_RADIUS);
  const gap = Math.max(0, L.minGap);
  let target = Math.max(0, Math.round(L.count));
  if (CONFIG.water.shape === "circle") {
    const circleArea = Math.PI * Math.max(0, waterSize() / 2 - 0.5) ** 2;
    target = Math.round(target * Math.min(1, circleArea / (S2 - 1) ** 2));
  }
  const pads2 = [];
  const maxTries = Math.max(1e3, target * 400);
  for (let tries = 0; pads2.length < target && tries < maxTries; tries++) {
    const s = sMin + rand2() * (sMax - sMin);
    const r = s * PAD_RADIUS;
    const x = rand2() * S2;
    const z = rand2() * S2;
    const yaw = rand2() * 360;
    if (!insideWater(x, z, r) || hitsPier(x, z, r)) continue;
    let close = false;
    for (const p of pads2) {
      if (Math.hypot(x - p.x, z - p.z) < r + p.s * PAD_RADIUS + gap) {
        close = true;
        break;
      }
    }
    if (!close) pads2.push({ x, z, s, yaw });
  }
  const regions = /* @__PURE__ */ new Map();
  const nr = Math.ceil(S2 / REGION);
  for (const p of pads2) {
    const ci = Math.min(nr - 1, Math.max(0, Math.floor(p.x / REGION)));
    const cj = Math.min(nr - 1, Math.max(0, Math.floor(p.z / REGION)));
    const key2 = ci + "," + cj;
    let ch = regions.get(key2);
    if (!ch) {
      ch = { cx: (ci + 0.5) * REGION, cz: (cj + 0.5) * REGION, pads: [] };
      regions.set(key2, ch);
    }
    ch.pads.push(p);
  }
  return [...regions.values()];
}

// src/level/daily.ts
var import_ecs5 = __toESM(require_dcl_stub_target());

// src/level/components.ts
var import_ecs3 = __toESM(require_dcl_stub_target());
var SeedHolder = import_ecs3.engine.defineComponent("labyrinthia::seed-holder", { seed: import_ecs3.Schemas.Int });
var seedHolder = import_ecs3.engine.addEntity();
SeedHolder.create(seedHolder, { seed: 0 });

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/animator.gen.js
var import_minimal = __toESM(require_minimal2());
function createBasePBAnimator() {
  return { states: [] };
}
var PBAnimator;
(function(PBAnimator2) {
  function encode(message, writer = import_minimal.default.Writer.create()) {
    for (const v of message.states) {
      PBAnimationState.encode(v, writer.uint32(10).fork()).ldelim();
    }
    return writer;
  }
  PBAnimator2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal.default.Reader ? input : import_minimal.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBAnimator();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.states.push(PBAnimationState.decode(reader, reader.uint32()));
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBAnimator2.decode = decode;
})(PBAnimator || (PBAnimator = {}));
function createBasePBAnimationState() {
  return { clip: "", playing: void 0, weight: void 0, speed: void 0, loop: void 0, shouldReset: void 0 };
}
var PBAnimationState;
(function(PBAnimationState2) {
  function encode(message, writer = import_minimal.default.Writer.create()) {
    if (message.clip !== "") {
      writer.uint32(18).string(message.clip);
    }
    if (message.playing !== void 0) {
      writer.uint32(24).bool(message.playing);
    }
    if (message.weight !== void 0) {
      writer.uint32(37).float(message.weight);
    }
    if (message.speed !== void 0) {
      writer.uint32(45).float(message.speed);
    }
    if (message.loop !== void 0) {
      writer.uint32(48).bool(message.loop);
    }
    if (message.shouldReset !== void 0) {
      writer.uint32(56).bool(message.shouldReset);
    }
    return writer;
  }
  PBAnimationState2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal.default.Reader ? input : import_minimal.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBAnimationState();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 2:
          if (tag !== 18) {
            break;
          }
          message.clip = reader.string();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.playing = reader.bool();
          continue;
        case 4:
          if (tag !== 37) {
            break;
          }
          message.weight = reader.float();
          continue;
        case 5:
          if (tag !== 45) {
            break;
          }
          message.speed = reader.float();
          continue;
        case 6:
          if (tag !== 48) {
            break;
          }
          message.loop = reader.bool();
          continue;
        case 7:
          if (tag !== 56) {
            break;
          }
          message.shouldReset = reader.bool();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBAnimationState2.decode = decode;
})(PBAnimationState || (PBAnimationState = {}));

// node_modules/@dcl/ecs/dist/components/generated/Animator.gen.js
var AnimatorSchema = {
  COMPONENT_ID: 1042,
  serialize(value, builder) {
    const writer = PBAnimator.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBAnimator.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBAnimator.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBAnimator"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/asset_load.gen.js
var import_minimal2 = __toESM(require_minimal2());
function createBasePBAssetLoad() {
  return { assets: [] };
}
var PBAssetLoad;
(function(PBAssetLoad2) {
  function encode(message, writer = import_minimal2.default.Writer.create()) {
    for (const v of message.assets) {
      writer.uint32(10).string(v);
    }
    return writer;
  }
  PBAssetLoad2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal2.default.Reader ? input : import_minimal2.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBAssetLoad();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.assets.push(reader.string());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBAssetLoad2.decode = decode;
})(PBAssetLoad || (PBAssetLoad = {}));

// node_modules/@dcl/ecs/dist/components/generated/AssetLoad.gen.js
var AssetLoadSchema = {
  COMPONENT_ID: 1213,
  serialize(value, builder) {
    const writer = PBAssetLoad.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBAssetLoad.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBAssetLoad.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBAssetLoad"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/asset_load_loading_state.gen.js
var import_minimal3 = __toESM(require_minimal2());
function createBasePBAssetLoadLoadingState() {
  return { currentState: 0, asset: "", timestamp: 0 };
}
var PBAssetLoadLoadingState;
(function(PBAssetLoadLoadingState2) {
  function encode(message, writer = import_minimal3.default.Writer.create()) {
    if (message.currentState !== 0) {
      writer.uint32(8).int32(message.currentState);
    }
    if (message.asset !== "") {
      writer.uint32(18).string(message.asset);
    }
    if (message.timestamp !== 0) {
      writer.uint32(24).uint32(message.timestamp);
    }
    return writer;
  }
  PBAssetLoadLoadingState2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal3.default.Reader ? input : import_minimal3.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBAssetLoadLoadingState();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.currentState = reader.int32();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.asset = reader.string();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.timestamp = reader.uint32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBAssetLoadLoadingState2.decode = decode;
})(PBAssetLoadLoadingState || (PBAssetLoadLoadingState = {}));

// node_modules/@dcl/ecs/dist/components/generated/AssetLoadLoadingState.gen.js
var AssetLoadLoadingStateSchema = {
  COMPONENT_ID: 1214,
  serialize(value, builder) {
    const writer = PBAssetLoadLoadingState.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBAssetLoadLoadingState.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBAssetLoadLoadingState.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBAssetLoadLoadingState"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/audio_analysis.gen.js
var import_minimal4 = __toESM(require_minimal2());
var PBAudioAnalysisMode;
(function(PBAudioAnalysisMode2) {
  PBAudioAnalysisMode2[PBAudioAnalysisMode2["MODE_RAW"] = 0] = "MODE_RAW";
  PBAudioAnalysisMode2[PBAudioAnalysisMode2["MODE_LOGARITHMIC"] = 1] = "MODE_LOGARITHMIC";
})(PBAudioAnalysisMode || (PBAudioAnalysisMode = {}));
function createBasePBAudioAnalysis() {
  return {
    mode: 0,
    amplitudeGain: void 0,
    bandsGain: void 0,
    amplitude: 0,
    band0: 0,
    band1: 0,
    band2: 0,
    band3: 0,
    band4: 0,
    band5: 0,
    band6: 0,
    band7: 0
  };
}
var PBAudioAnalysis;
(function(PBAudioAnalysis2) {
  function encode(message, writer = import_minimal4.default.Writer.create()) {
    if (message.mode !== 0) {
      writer.uint32(8).int32(message.mode);
    }
    if (message.amplitudeGain !== void 0) {
      writer.uint32(805).float(message.amplitudeGain);
    }
    if (message.bandsGain !== void 0) {
      writer.uint32(813).float(message.bandsGain);
    }
    if (message.amplitude !== 0) {
      writer.uint32(1605).float(message.amplitude);
    }
    if (message.band0 !== 0) {
      writer.uint32(1613).float(message.band0);
    }
    if (message.band1 !== 0) {
      writer.uint32(1621).float(message.band1);
    }
    if (message.band2 !== 0) {
      writer.uint32(1629).float(message.band2);
    }
    if (message.band3 !== 0) {
      writer.uint32(1637).float(message.band3);
    }
    if (message.band4 !== 0) {
      writer.uint32(1645).float(message.band4);
    }
    if (message.band5 !== 0) {
      writer.uint32(1653).float(message.band5);
    }
    if (message.band6 !== 0) {
      writer.uint32(1661).float(message.band6);
    }
    if (message.band7 !== 0) {
      writer.uint32(1669).float(message.band7);
    }
    return writer;
  }
  PBAudioAnalysis2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal4.default.Reader ? input : import_minimal4.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBAudioAnalysis();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.mode = reader.int32();
          continue;
        case 100:
          if (tag !== 805) {
            break;
          }
          message.amplitudeGain = reader.float();
          continue;
        case 101:
          if (tag !== 813) {
            break;
          }
          message.bandsGain = reader.float();
          continue;
        case 200:
          if (tag !== 1605) {
            break;
          }
          message.amplitude = reader.float();
          continue;
        case 201:
          if (tag !== 1613) {
            break;
          }
          message.band0 = reader.float();
          continue;
        case 202:
          if (tag !== 1621) {
            break;
          }
          message.band1 = reader.float();
          continue;
        case 203:
          if (tag !== 1629) {
            break;
          }
          message.band2 = reader.float();
          continue;
        case 204:
          if (tag !== 1637) {
            break;
          }
          message.band3 = reader.float();
          continue;
        case 205:
          if (tag !== 1645) {
            break;
          }
          message.band4 = reader.float();
          continue;
        case 206:
          if (tag !== 1653) {
            break;
          }
          message.band5 = reader.float();
          continue;
        case 207:
          if (tag !== 1661) {
            break;
          }
          message.band6 = reader.float();
          continue;
        case 208:
          if (tag !== 1669) {
            break;
          }
          message.band7 = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBAudioAnalysis2.decode = decode;
})(PBAudioAnalysis || (PBAudioAnalysis = {}));

// node_modules/@dcl/ecs/dist/components/generated/AudioAnalysis.gen.js
var AudioAnalysisSchema = {
  COMPONENT_ID: 1212,
  serialize(value, builder) {
    const writer = PBAudioAnalysis.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBAudioAnalysis.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBAudioAnalysis.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBAudioAnalysis"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/audio_event.gen.js
var import_minimal5 = __toESM(require_minimal2());
function createBasePBAudioEvent() {
  return { state: 0, timestamp: 0 };
}
var PBAudioEvent;
(function(PBAudioEvent2) {
  function encode(message, writer = import_minimal5.default.Writer.create()) {
    if (message.state !== 0) {
      writer.uint32(8).int32(message.state);
    }
    if (message.timestamp !== 0) {
      writer.uint32(16).uint32(message.timestamp);
    }
    return writer;
  }
  PBAudioEvent2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal5.default.Reader ? input : import_minimal5.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBAudioEvent();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.state = reader.int32();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.timestamp = reader.uint32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBAudioEvent2.decode = decode;
})(PBAudioEvent || (PBAudioEvent = {}));

// node_modules/@dcl/ecs/dist/components/generated/AudioEvent.gen.js
var AudioEventSchema = {
  COMPONENT_ID: 1105,
  serialize(value, builder) {
    const writer = PBAudioEvent.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBAudioEvent.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBAudioEvent.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBAudioEvent"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/audio_source.gen.js
var import_minimal6 = __toESM(require_minimal2());
function createBasePBAudioSource() {
  return {
    playing: void 0,
    volume: void 0,
    loop: void 0,
    pitch: void 0,
    audioClipUrl: "",
    currentTime: void 0,
    global: void 0
  };
}
var PBAudioSource;
(function(PBAudioSource2) {
  function encode(message, writer = import_minimal6.default.Writer.create()) {
    if (message.playing !== void 0) {
      writer.uint32(8).bool(message.playing);
    }
    if (message.volume !== void 0) {
      writer.uint32(21).float(message.volume);
    }
    if (message.loop !== void 0) {
      writer.uint32(24).bool(message.loop);
    }
    if (message.pitch !== void 0) {
      writer.uint32(37).float(message.pitch);
    }
    if (message.audioClipUrl !== "") {
      writer.uint32(42).string(message.audioClipUrl);
    }
    if (message.currentTime !== void 0) {
      writer.uint32(53).float(message.currentTime);
    }
    if (message.global !== void 0) {
      writer.uint32(56).bool(message.global);
    }
    return writer;
  }
  PBAudioSource2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal6.default.Reader ? input : import_minimal6.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBAudioSource();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.playing = reader.bool();
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.volume = reader.float();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.loop = reader.bool();
          continue;
        case 4:
          if (tag !== 37) {
            break;
          }
          message.pitch = reader.float();
          continue;
        case 5:
          if (tag !== 42) {
            break;
          }
          message.audioClipUrl = reader.string();
          continue;
        case 6:
          if (tag !== 53) {
            break;
          }
          message.currentTime = reader.float();
          continue;
        case 7:
          if (tag !== 56) {
            break;
          }
          message.global = reader.bool();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBAudioSource2.decode = decode;
})(PBAudioSource || (PBAudioSource = {}));

// node_modules/@dcl/ecs/dist/components/generated/AudioSource.gen.js
var AudioSourceSchema = {
  COMPONENT_ID: 1020,
  serialize(value, builder) {
    const writer = PBAudioSource.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBAudioSource.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBAudioSource.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBAudioSource"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/audio_stream.gen.js
var import_minimal7 = __toESM(require_minimal2());
function createBasePBAudioStream() {
  return {
    playing: void 0,
    volume: void 0,
    url: "",
    spatial: void 0,
    spatialMinDistance: void 0,
    spatialMaxDistance: void 0
  };
}
var PBAudioStream;
(function(PBAudioStream2) {
  function encode(message, writer = import_minimal7.default.Writer.create()) {
    if (message.playing !== void 0) {
      writer.uint32(8).bool(message.playing);
    }
    if (message.volume !== void 0) {
      writer.uint32(21).float(message.volume);
    }
    if (message.url !== "") {
      writer.uint32(26).string(message.url);
    }
    if (message.spatial !== void 0) {
      writer.uint32(32).bool(message.spatial);
    }
    if (message.spatialMinDistance !== void 0) {
      writer.uint32(45).float(message.spatialMinDistance);
    }
    if (message.spatialMaxDistance !== void 0) {
      writer.uint32(53).float(message.spatialMaxDistance);
    }
    return writer;
  }
  PBAudioStream2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal7.default.Reader ? input : import_minimal7.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBAudioStream();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.playing = reader.bool();
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.volume = reader.float();
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.url = reader.string();
          continue;
        case 4:
          if (tag !== 32) {
            break;
          }
          message.spatial = reader.bool();
          continue;
        case 5:
          if (tag !== 45) {
            break;
          }
          message.spatialMinDistance = reader.float();
          continue;
        case 6:
          if (tag !== 53) {
            break;
          }
          message.spatialMaxDistance = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBAudioStream2.decode = decode;
})(PBAudioStream || (PBAudioStream = {}));

// node_modules/@dcl/ecs/dist/components/generated/AudioStream.gen.js
var AudioStreamSchema = {
  COMPONENT_ID: 1021,
  serialize(value, builder) {
    const writer = PBAudioStream.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBAudioStream.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBAudioStream.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBAudioStream"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/avatar_attach.gen.js
var import_minimal8 = __toESM(require_minimal2());
var AvatarAnchorPointType;
(function(AvatarAnchorPointType2) {
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_POSITION"] = 0] = "AAPT_POSITION";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_NAME_TAG"] = 1] = "AAPT_NAME_TAG";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_HEAD"] = 4] = "AAPT_HEAD";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_NECK"] = 5] = "AAPT_NECK";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_SPINE"] = 6] = "AAPT_SPINE";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_SPINE1"] = 7] = "AAPT_SPINE1";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_SPINE2"] = 8] = "AAPT_SPINE2";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_HIP"] = 9] = "AAPT_HIP";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_LEFT_SHOULDER"] = 10] = "AAPT_LEFT_SHOULDER";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_LEFT_ARM"] = 11] = "AAPT_LEFT_ARM";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_LEFT_FOREARM"] = 12] = "AAPT_LEFT_FOREARM";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_LEFT_HAND"] = 2] = "AAPT_LEFT_HAND";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_LEFT_HAND_INDEX"] = 13] = "AAPT_LEFT_HAND_INDEX";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_RIGHT_SHOULDER"] = 14] = "AAPT_RIGHT_SHOULDER";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_RIGHT_ARM"] = 15] = "AAPT_RIGHT_ARM";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_RIGHT_FOREARM"] = 16] = "AAPT_RIGHT_FOREARM";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_RIGHT_HAND"] = 3] = "AAPT_RIGHT_HAND";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_RIGHT_HAND_INDEX"] = 17] = "AAPT_RIGHT_HAND_INDEX";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_LEFT_UP_LEG"] = 18] = "AAPT_LEFT_UP_LEG";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_LEFT_LEG"] = 19] = "AAPT_LEFT_LEG";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_LEFT_FOOT"] = 20] = "AAPT_LEFT_FOOT";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_LEFT_TOE_BASE"] = 21] = "AAPT_LEFT_TOE_BASE";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_RIGHT_UP_LEG"] = 22] = "AAPT_RIGHT_UP_LEG";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_RIGHT_LEG"] = 23] = "AAPT_RIGHT_LEG";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_RIGHT_FOOT"] = 24] = "AAPT_RIGHT_FOOT";
  AvatarAnchorPointType2[AvatarAnchorPointType2["AAPT_RIGHT_TOE_BASE"] = 25] = "AAPT_RIGHT_TOE_BASE";
})(AvatarAnchorPointType || (AvatarAnchorPointType = {}));
function createBasePBAvatarAttach() {
  return { avatarId: void 0, anchorPointId: 0 };
}
var PBAvatarAttach;
(function(PBAvatarAttach2) {
  function encode(message, writer = import_minimal8.default.Writer.create()) {
    if (message.avatarId !== void 0) {
      writer.uint32(10).string(message.avatarId);
    }
    if (message.anchorPointId !== 0) {
      writer.uint32(16).int32(message.anchorPointId);
    }
    return writer;
  }
  PBAvatarAttach2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal8.default.Reader ? input : import_minimal8.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBAvatarAttach();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.avatarId = reader.string();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.anchorPointId = reader.int32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBAvatarAttach2.decode = decode;
})(PBAvatarAttach || (PBAvatarAttach = {}));

// node_modules/@dcl/ecs/dist/components/generated/AvatarAttach.gen.js
var AvatarAttachSchema = {
  COMPONENT_ID: 1073,
  serialize(value, builder) {
    const writer = PBAvatarAttach.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBAvatarAttach.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBAvatarAttach.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBAvatarAttach"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/avatar_base.gen.js
var import_minimal10 = __toESM(require_minimal2());

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/common/colors.gen.js
var import_minimal9 = __toESM(require_minimal2());
function createBaseColor3() {
  return { r: 0, g: 0, b: 0 };
}
var Color32;
(function(Color33) {
  function encode(message, writer = import_minimal9.default.Writer.create()) {
    if (message.r !== 0) {
      writer.uint32(13).float(message.r);
    }
    if (message.g !== 0) {
      writer.uint32(21).float(message.g);
    }
    if (message.b !== 0) {
      writer.uint32(29).float(message.b);
    }
    return writer;
  }
  Color33.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal9.default.Reader ? input : import_minimal9.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseColor3();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.r = reader.float();
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.g = reader.float();
          continue;
        case 3:
          if (tag !== 29) {
            break;
          }
          message.b = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  Color33.decode = decode;
})(Color32 || (Color32 = {}));
function createBaseColor4() {
  return { r: 0, g: 0, b: 0, a: 0 };
}
var Color42;
(function(Color43) {
  function encode(message, writer = import_minimal9.default.Writer.create()) {
    if (message.r !== 0) {
      writer.uint32(13).float(message.r);
    }
    if (message.g !== 0) {
      writer.uint32(21).float(message.g);
    }
    if (message.b !== 0) {
      writer.uint32(29).float(message.b);
    }
    if (message.a !== 0) {
      writer.uint32(37).float(message.a);
    }
    return writer;
  }
  Color43.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal9.default.Reader ? input : import_minimal9.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseColor4();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.r = reader.float();
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.g = reader.float();
          continue;
        case 3:
          if (tag !== 29) {
            break;
          }
          message.b = reader.float();
          continue;
        case 4:
          if (tag !== 37) {
            break;
          }
          message.a = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  Color43.decode = decode;
})(Color42 || (Color42 = {}));
function createBaseColorRange() {
  return { start: void 0, end: void 0 };
}
var ColorRange;
(function(ColorRange2) {
  function encode(message, writer = import_minimal9.default.Writer.create()) {
    if (message.start !== void 0) {
      Color42.encode(message.start, writer.uint32(10).fork()).ldelim();
    }
    if (message.end !== void 0) {
      Color42.encode(message.end, writer.uint32(18).fork()).ldelim();
    }
    return writer;
  }
  ColorRange2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal9.default.Reader ? input : import_minimal9.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseColorRange();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.start = Color42.decode(reader, reader.uint32());
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.end = Color42.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  ColorRange2.decode = decode;
})(ColorRange || (ColorRange = {}));

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/avatar_base.gen.js
function createBasePBAvatarBase() {
  return {
    skinColor: void 0,
    eyesColor: void 0,
    hairColor: void 0,
    bodyShapeUrn: "",
    name: "",
    talking: void 0
  };
}
var PBAvatarBase;
(function(PBAvatarBase2) {
  function encode(message, writer = import_minimal10.default.Writer.create()) {
    if (message.skinColor !== void 0) {
      Color32.encode(message.skinColor, writer.uint32(10).fork()).ldelim();
    }
    if (message.eyesColor !== void 0) {
      Color32.encode(message.eyesColor, writer.uint32(18).fork()).ldelim();
    }
    if (message.hairColor !== void 0) {
      Color32.encode(message.hairColor, writer.uint32(26).fork()).ldelim();
    }
    if (message.bodyShapeUrn !== "") {
      writer.uint32(34).string(message.bodyShapeUrn);
    }
    if (message.name !== "") {
      writer.uint32(42).string(message.name);
    }
    if (message.talking !== void 0) {
      writer.uint32(48).bool(message.talking);
    }
    return writer;
  }
  PBAvatarBase2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal10.default.Reader ? input : import_minimal10.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBAvatarBase();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.skinColor = Color32.decode(reader, reader.uint32());
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.eyesColor = Color32.decode(reader, reader.uint32());
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.hairColor = Color32.decode(reader, reader.uint32());
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.bodyShapeUrn = reader.string();
          continue;
        case 5:
          if (tag !== 42) {
            break;
          }
          message.name = reader.string();
          continue;
        case 6:
          if (tag !== 48) {
            break;
          }
          message.talking = reader.bool();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBAvatarBase2.decode = decode;
})(PBAvatarBase || (PBAvatarBase = {}));

// node_modules/@dcl/ecs/dist/components/generated/AvatarBase.gen.js
var AvatarBaseSchema = {
  COMPONENT_ID: 1087,
  serialize(value, builder) {
    const writer = PBAvatarBase.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBAvatarBase.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBAvatarBase.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBAvatarBase"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/avatar_emote_command.gen.js
var import_minimal11 = __toESM(require_minimal2());
var EmoteState;
(function(EmoteState2) {
  EmoteState2[EmoteState2["ES_STARTED"] = 0] = "ES_STARTED";
  EmoteState2[EmoteState2["ES_FINISHED"] = 1] = "ES_FINISHED";
  EmoteState2[EmoteState2["ES_INTERRUPTED"] = 2] = "ES_INTERRUPTED";
})(EmoteState || (EmoteState = {}));
function createBasePBAvatarEmoteCommand() {
  return { emoteUrn: "", loop: false, timestamp: 0, mask: void 0, state: void 0 };
}
var PBAvatarEmoteCommand;
(function(PBAvatarEmoteCommand2) {
  function encode(message, writer = import_minimal11.default.Writer.create()) {
    if (message.emoteUrn !== "") {
      writer.uint32(10).string(message.emoteUrn);
    }
    if (message.loop === true) {
      writer.uint32(16).bool(message.loop);
    }
    if (message.timestamp !== 0) {
      writer.uint32(24).uint32(message.timestamp);
    }
    if (message.mask !== void 0) {
      writer.uint32(32).int32(message.mask);
    }
    if (message.state !== void 0) {
      writer.uint32(40).int32(message.state);
    }
    return writer;
  }
  PBAvatarEmoteCommand2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal11.default.Reader ? input : import_minimal11.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBAvatarEmoteCommand();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.emoteUrn = reader.string();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.loop = reader.bool();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.timestamp = reader.uint32();
          continue;
        case 4:
          if (tag !== 32) {
            break;
          }
          message.mask = reader.int32();
          continue;
        case 5:
          if (tag !== 40) {
            break;
          }
          message.state = reader.int32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBAvatarEmoteCommand2.decode = decode;
})(PBAvatarEmoteCommand || (PBAvatarEmoteCommand = {}));

// node_modules/@dcl/ecs/dist/components/generated/AvatarEmoteCommand.gen.js
var AvatarEmoteCommandSchema = {
  COMPONENT_ID: 1088,
  serialize(value, builder) {
    const writer = PBAvatarEmoteCommand.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBAvatarEmoteCommand.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBAvatarEmoteCommand.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBAvatarEmoteCommand"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/avatar_equipped_data.gen.js
var import_minimal12 = __toESM(require_minimal2());
function createBasePBAvatarEquippedData() {
  return { wearableUrns: [], emoteUrns: [], wearables: [], forceRender: [] };
}
var PBAvatarEquippedData;
(function(PBAvatarEquippedData2) {
  function encode(message, writer = import_minimal12.default.Writer.create()) {
    for (const v of message.wearableUrns) {
      writer.uint32(10).string(v);
    }
    for (const v of message.emoteUrns) {
      writer.uint32(18).string(v);
    }
    for (const v of message.wearables) {
      PBAvatarEquippedData_EquippedWearable.encode(v, writer.uint32(26).fork()).ldelim();
    }
    for (const v of message.forceRender) {
      writer.uint32(34).string(v);
    }
    return writer;
  }
  PBAvatarEquippedData2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal12.default.Reader ? input : import_minimal12.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBAvatarEquippedData();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.wearableUrns.push(reader.string());
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.emoteUrns.push(reader.string());
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.wearables.push(PBAvatarEquippedData_EquippedWearable.decode(reader, reader.uint32()));
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.forceRender.push(reader.string());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBAvatarEquippedData2.decode = decode;
})(PBAvatarEquippedData || (PBAvatarEquippedData = {}));
function createBasePBAvatarEquippedData_EquippedWearable() {
  return { urn: "", visible: void 0 };
}
var PBAvatarEquippedData_EquippedWearable;
(function(PBAvatarEquippedData_EquippedWearable2) {
  function encode(message, writer = import_minimal12.default.Writer.create()) {
    if (message.urn !== "") {
      writer.uint32(10).string(message.urn);
    }
    if (message.visible !== void 0) {
      writer.uint32(16).bool(message.visible);
    }
    return writer;
  }
  PBAvatarEquippedData_EquippedWearable2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal12.default.Reader ? input : import_minimal12.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBAvatarEquippedData_EquippedWearable();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.urn = reader.string();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.visible = reader.bool();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBAvatarEquippedData_EquippedWearable2.decode = decode;
})(PBAvatarEquippedData_EquippedWearable || (PBAvatarEquippedData_EquippedWearable = {}));

// node_modules/@dcl/ecs/dist/components/generated/AvatarEquippedData.gen.js
var AvatarEquippedDataSchema = {
  COMPONENT_ID: 1091,
  serialize(value, builder) {
    const writer = PBAvatarEquippedData.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBAvatarEquippedData.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBAvatarEquippedData.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBAvatarEquippedData"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/avatar_locomotion_settings.gen.js
var import_minimal13 = __toESM(require_minimal2());
function createBasePBAvatarLocomotionSettings() {
  return {
    walkSpeed: void 0,
    jogSpeed: void 0,
    runSpeed: void 0,
    jumpHeight: void 0,
    runJumpHeight: void 0,
    hardLandingCooldown: void 0,
    doubleJumpHeight: void 0,
    glidingSpeed: void 0,
    glidingFallingSpeed: void 0
  };
}
var PBAvatarLocomotionSettings;
(function(PBAvatarLocomotionSettings2) {
  function encode(message, writer = import_minimal13.default.Writer.create()) {
    if (message.walkSpeed !== void 0) {
      writer.uint32(13).float(message.walkSpeed);
    }
    if (message.jogSpeed !== void 0) {
      writer.uint32(21).float(message.jogSpeed);
    }
    if (message.runSpeed !== void 0) {
      writer.uint32(29).float(message.runSpeed);
    }
    if (message.jumpHeight !== void 0) {
      writer.uint32(37).float(message.jumpHeight);
    }
    if (message.runJumpHeight !== void 0) {
      writer.uint32(45).float(message.runJumpHeight);
    }
    if (message.hardLandingCooldown !== void 0) {
      writer.uint32(53).float(message.hardLandingCooldown);
    }
    if (message.doubleJumpHeight !== void 0) {
      writer.uint32(61).float(message.doubleJumpHeight);
    }
    if (message.glidingSpeed !== void 0) {
      writer.uint32(69).float(message.glidingSpeed);
    }
    if (message.glidingFallingSpeed !== void 0) {
      writer.uint32(77).float(message.glidingFallingSpeed);
    }
    return writer;
  }
  PBAvatarLocomotionSettings2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal13.default.Reader ? input : import_minimal13.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBAvatarLocomotionSettings();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.walkSpeed = reader.float();
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.jogSpeed = reader.float();
          continue;
        case 3:
          if (tag !== 29) {
            break;
          }
          message.runSpeed = reader.float();
          continue;
        case 4:
          if (tag !== 37) {
            break;
          }
          message.jumpHeight = reader.float();
          continue;
        case 5:
          if (tag !== 45) {
            break;
          }
          message.runJumpHeight = reader.float();
          continue;
        case 6:
          if (tag !== 53) {
            break;
          }
          message.hardLandingCooldown = reader.float();
          continue;
        case 7:
          if (tag !== 61) {
            break;
          }
          message.doubleJumpHeight = reader.float();
          continue;
        case 8:
          if (tag !== 69) {
            break;
          }
          message.glidingSpeed = reader.float();
          continue;
        case 9:
          if (tag !== 77) {
            break;
          }
          message.glidingFallingSpeed = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBAvatarLocomotionSettings2.decode = decode;
})(PBAvatarLocomotionSettings || (PBAvatarLocomotionSettings = {}));

// node_modules/@dcl/ecs/dist/components/generated/AvatarLocomotionSettings.gen.js
var AvatarLocomotionSettingsSchema = {
  COMPONENT_ID: 1211,
  serialize(value, builder) {
    const writer = PBAvatarLocomotionSettings.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBAvatarLocomotionSettings.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBAvatarLocomotionSettings.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBAvatarLocomotionSettings"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/avatar_modifier_area.gen.js
var import_minimal15 = __toESM(require_minimal2());

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/common/vectors.gen.js
var import_minimal14 = __toESM(require_minimal2());
function createBasePosition() {
  return { x: 0, y: 0, z: 0 };
}
var Position;
(function(Position2) {
  function encode(message, writer = import_minimal14.default.Writer.create()) {
    if (message.x !== 0) {
      writer.uint32(13).float(message.x);
    }
    if (message.y !== 0) {
      writer.uint32(21).float(message.y);
    }
    if (message.z !== 0) {
      writer.uint32(29).float(message.z);
    }
    return writer;
  }
  Position2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal14.default.Reader ? input : import_minimal14.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePosition();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.x = reader.float();
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.y = reader.float();
          continue;
        case 3:
          if (tag !== 29) {
            break;
          }
          message.z = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  Position2.decode = decode;
})(Position || (Position = {}));
function createBaseVector3() {
  return { x: 0, y: 0, z: 0 };
}
var Vector32;
(function(Vector34) {
  function encode(message, writer = import_minimal14.default.Writer.create()) {
    if (message.x !== 0) {
      writer.uint32(13).float(message.x);
    }
    if (message.y !== 0) {
      writer.uint32(21).float(message.y);
    }
    if (message.z !== 0) {
      writer.uint32(29).float(message.z);
    }
    return writer;
  }
  Vector34.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal14.default.Reader ? input : import_minimal14.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseVector3();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.x = reader.float();
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.y = reader.float();
          continue;
        case 3:
          if (tag !== 29) {
            break;
          }
          message.z = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  Vector34.decode = decode;
})(Vector32 || (Vector32 = {}));
function createBaseVector2() {
  return { x: 0, y: 0 };
}
var Vector22;
(function(Vector23) {
  function encode(message, writer = import_minimal14.default.Writer.create()) {
    if (message.x !== 0) {
      writer.uint32(13).float(message.x);
    }
    if (message.y !== 0) {
      writer.uint32(21).float(message.y);
    }
    return writer;
  }
  Vector23.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal14.default.Reader ? input : import_minimal14.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseVector2();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.x = reader.float();
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.y = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  Vector23.decode = decode;
})(Vector22 || (Vector22 = {}));
function createBaseQuaternion() {
  return { x: 0, y: 0, z: 0, w: 0 };
}
var Quaternion2;
(function(Quaternion3) {
  function encode(message, writer = import_minimal14.default.Writer.create()) {
    if (message.x !== 0) {
      writer.uint32(13).float(message.x);
    }
    if (message.y !== 0) {
      writer.uint32(21).float(message.y);
    }
    if (message.z !== 0) {
      writer.uint32(29).float(message.z);
    }
    if (message.w !== 0) {
      writer.uint32(37).float(message.w);
    }
    return writer;
  }
  Quaternion3.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal14.default.Reader ? input : import_minimal14.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseQuaternion();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.x = reader.float();
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.y = reader.float();
          continue;
        case 3:
          if (tag !== 29) {
            break;
          }
          message.z = reader.float();
          continue;
        case 4:
          if (tag !== 37) {
            break;
          }
          message.w = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  Quaternion3.decode = decode;
})(Quaternion2 || (Quaternion2 = {}));

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/avatar_modifier_area.gen.js
var AvatarModifierType;
(function(AvatarModifierType2) {
  AvatarModifierType2[AvatarModifierType2["AMT_HIDE_AVATARS"] = 0] = "AMT_HIDE_AVATARS";
  AvatarModifierType2[AvatarModifierType2["AMT_DISABLE_PASSPORTS"] = 1] = "AMT_DISABLE_PASSPORTS";
  AvatarModifierType2[AvatarModifierType2["AMT_HIDE_NAMETAGS"] = 2] = "AMT_HIDE_NAMETAGS";
})(AvatarModifierType || (AvatarModifierType = {}));
var AvatarControlType;
(function(AvatarControlType2) {
  AvatarControlType2[AvatarControlType2["CCT_NONE"] = 0] = "CCT_NONE";
  AvatarControlType2[AvatarControlType2["CCT_RELATIVE"] = 1] = "CCT_RELATIVE";
  AvatarControlType2[AvatarControlType2["CCT_TANK"] = 2] = "CCT_TANK";
})(AvatarControlType || (AvatarControlType = {}));
function createBasePBAvatarModifierArea() {
  return { area: void 0, excludeIds: [], modifiers: [], movementSettings: void 0, useColliderRange: void 0 };
}
var PBAvatarModifierArea;
(function(PBAvatarModifierArea2) {
  function encode(message, writer = import_minimal15.default.Writer.create()) {
    if (message.area !== void 0) {
      Vector32.encode(message.area, writer.uint32(10).fork()).ldelim();
    }
    for (const v of message.excludeIds) {
      writer.uint32(18).string(v);
    }
    writer.uint32(26).fork();
    for (const v of message.modifiers) {
      writer.int32(v);
    }
    writer.ldelim();
    if (message.movementSettings !== void 0) {
      AvatarMovementSettings.encode(message.movementSettings, writer.uint32(34).fork()).ldelim();
    }
    if (message.useColliderRange !== void 0) {
      writer.uint32(40).bool(message.useColliderRange);
    }
    return writer;
  }
  PBAvatarModifierArea2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal15.default.Reader ? input : import_minimal15.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBAvatarModifierArea();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.area = Vector32.decode(reader, reader.uint32());
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.excludeIds.push(reader.string());
          continue;
        case 3:
          if (tag === 24) {
            message.modifiers.push(reader.int32());
            continue;
          }
          if (tag === 26) {
            const end2 = reader.uint32() + reader.pos;
            while (reader.pos < end2) {
              message.modifiers.push(reader.int32());
            }
            continue;
          }
          break;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.movementSettings = AvatarMovementSettings.decode(reader, reader.uint32());
          continue;
        case 5:
          if (tag !== 40) {
            break;
          }
          message.useColliderRange = reader.bool();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBAvatarModifierArea2.decode = decode;
})(PBAvatarModifierArea || (PBAvatarModifierArea = {}));
function createBaseAvatarMovementSettings() {
  return {
    controlMode: void 0,
    runSpeed: void 0,
    friction: void 0,
    gravity: void 0,
    jumpHeight: void 0,
    maxFallSpeed: void 0,
    turnSpeed: void 0,
    walkSpeed: void 0,
    allowWeightedMovement: void 0
  };
}
var AvatarMovementSettings;
(function(AvatarMovementSettings2) {
  function encode(message, writer = import_minimal15.default.Writer.create()) {
    if (message.controlMode !== void 0) {
      writer.uint32(8).int32(message.controlMode);
    }
    if (message.runSpeed !== void 0) {
      writer.uint32(21).float(message.runSpeed);
    }
    if (message.friction !== void 0) {
      writer.uint32(29).float(message.friction);
    }
    if (message.gravity !== void 0) {
      writer.uint32(37).float(message.gravity);
    }
    if (message.jumpHeight !== void 0) {
      writer.uint32(45).float(message.jumpHeight);
    }
    if (message.maxFallSpeed !== void 0) {
      writer.uint32(53).float(message.maxFallSpeed);
    }
    if (message.turnSpeed !== void 0) {
      writer.uint32(61).float(message.turnSpeed);
    }
    if (message.walkSpeed !== void 0) {
      writer.uint32(69).float(message.walkSpeed);
    }
    if (message.allowWeightedMovement !== void 0) {
      writer.uint32(72).bool(message.allowWeightedMovement);
    }
    return writer;
  }
  AvatarMovementSettings2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal15.default.Reader ? input : import_minimal15.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseAvatarMovementSettings();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.controlMode = reader.int32();
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.runSpeed = reader.float();
          continue;
        case 3:
          if (tag !== 29) {
            break;
          }
          message.friction = reader.float();
          continue;
        case 4:
          if (tag !== 37) {
            break;
          }
          message.gravity = reader.float();
          continue;
        case 5:
          if (tag !== 45) {
            break;
          }
          message.jumpHeight = reader.float();
          continue;
        case 6:
          if (tag !== 53) {
            break;
          }
          message.maxFallSpeed = reader.float();
          continue;
        case 7:
          if (tag !== 61) {
            break;
          }
          message.turnSpeed = reader.float();
          continue;
        case 8:
          if (tag !== 69) {
            break;
          }
          message.walkSpeed = reader.float();
          continue;
        case 9:
          if (tag !== 72) {
            break;
          }
          message.allowWeightedMovement = reader.bool();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  AvatarMovementSettings2.decode = decode;
})(AvatarMovementSettings || (AvatarMovementSettings = {}));

// node_modules/@dcl/ecs/dist/components/generated/AvatarModifierArea.gen.js
var AvatarModifierAreaSchema = {
  COMPONENT_ID: 1070,
  serialize(value, builder) {
    const writer = PBAvatarModifierArea.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBAvatarModifierArea.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBAvatarModifierArea.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBAvatarModifierArea"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/avatar_nametag.gen.js
var import_minimal16 = __toESM(require_minimal2());
function createBasePBAvatarNametag() {
  return { label: "", labelColor: void 0, backgroundColor: void 0, borderColor: void 0 };
}
var PBAvatarNametag;
(function(PBAvatarNametag2) {
  function encode(message, writer = import_minimal16.default.Writer.create()) {
    if (message.label !== "") {
      writer.uint32(10).string(message.label);
    }
    if (message.labelColor !== void 0) {
      Color32.encode(message.labelColor, writer.uint32(18).fork()).ldelim();
    }
    if (message.backgroundColor !== void 0) {
      Color32.encode(message.backgroundColor, writer.uint32(26).fork()).ldelim();
    }
    if (message.borderColor !== void 0) {
      Color32.encode(message.borderColor, writer.uint32(34).fork()).ldelim();
    }
    return writer;
  }
  PBAvatarNametag2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal16.default.Reader ? input : import_minimal16.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBAvatarNametag();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.label = reader.string();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.labelColor = Color32.decode(reader, reader.uint32());
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.backgroundColor = Color32.decode(reader, reader.uint32());
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.borderColor = Color32.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBAvatarNametag2.decode = decode;
})(PBAvatarNametag || (PBAvatarNametag = {}));

// node_modules/@dcl/ecs/dist/components/generated/AvatarNametag.gen.js
var AvatarNametagSchema = {
  COMPONENT_ID: 1221,
  serialize(value, builder) {
    const writer = PBAvatarNametag.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBAvatarNametag.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBAvatarNametag.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBAvatarNametag"
  }
};

// node_modules/long/index.js
var wasm = null;
try {
  wasm = new WebAssembly.Instance(
    new WebAssembly.Module(
      new Uint8Array([
        // \0asm
        0,
        97,
        115,
        109,
        // version 1
        1,
        0,
        0,
        0,
        // section "type"
        1,
        13,
        2,
        // 0, () => i32
        96,
        0,
        1,
        127,
        // 1, (i32, i32, i32, i32) => i32
        96,
        4,
        127,
        127,
        127,
        127,
        1,
        127,
        // section "function"
        3,
        7,
        6,
        // 0, type 0
        0,
        // 1, type 1
        1,
        // 2, type 1
        1,
        // 3, type 1
        1,
        // 4, type 1
        1,
        // 5, type 1
        1,
        // section "global"
        6,
        6,
        1,
        // 0, "high", mutable i32
        127,
        1,
        65,
        0,
        11,
        // section "export"
        7,
        50,
        6,
        // 0, "mul"
        3,
        109,
        117,
        108,
        0,
        1,
        // 1, "div_s"
        5,
        100,
        105,
        118,
        95,
        115,
        0,
        2,
        // 2, "div_u"
        5,
        100,
        105,
        118,
        95,
        117,
        0,
        3,
        // 3, "rem_s"
        5,
        114,
        101,
        109,
        95,
        115,
        0,
        4,
        // 4, "rem_u"
        5,
        114,
        101,
        109,
        95,
        117,
        0,
        5,
        // 5, "get_high"
        8,
        103,
        101,
        116,
        95,
        104,
        105,
        103,
        104,
        0,
        0,
        // section "code"
        10,
        191,
        1,
        6,
        // 0, "get_high"
        4,
        0,
        35,
        0,
        11,
        // 1, "mul"
        36,
        1,
        1,
        126,
        32,
        0,
        173,
        32,
        1,
        173,
        66,
        32,
        134,
        132,
        32,
        2,
        173,
        32,
        3,
        173,
        66,
        32,
        134,
        132,
        126,
        34,
        4,
        66,
        32,
        135,
        167,
        36,
        0,
        32,
        4,
        167,
        11,
        // 2, "div_s"
        36,
        1,
        1,
        126,
        32,
        0,
        173,
        32,
        1,
        173,
        66,
        32,
        134,
        132,
        32,
        2,
        173,
        32,
        3,
        173,
        66,
        32,
        134,
        132,
        127,
        34,
        4,
        66,
        32,
        135,
        167,
        36,
        0,
        32,
        4,
        167,
        11,
        // 3, "div_u"
        36,
        1,
        1,
        126,
        32,
        0,
        173,
        32,
        1,
        173,
        66,
        32,
        134,
        132,
        32,
        2,
        173,
        32,
        3,
        173,
        66,
        32,
        134,
        132,
        128,
        34,
        4,
        66,
        32,
        135,
        167,
        36,
        0,
        32,
        4,
        167,
        11,
        // 4, "rem_s"
        36,
        1,
        1,
        126,
        32,
        0,
        173,
        32,
        1,
        173,
        66,
        32,
        134,
        132,
        32,
        2,
        173,
        32,
        3,
        173,
        66,
        32,
        134,
        132,
        129,
        34,
        4,
        66,
        32,
        135,
        167,
        36,
        0,
        32,
        4,
        167,
        11,
        // 5, "rem_u"
        36,
        1,
        1,
        126,
        32,
        0,
        173,
        32,
        1,
        173,
        66,
        32,
        134,
        132,
        32,
        2,
        173,
        32,
        3,
        173,
        66,
        32,
        134,
        132,
        130,
        34,
        4,
        66,
        32,
        135,
        167,
        36,
        0,
        32,
        4,
        167,
        11
      ])
    ),
    {}
  ).exports;
} catch {
}
function Long(low, high, unsigned) {
  this.low = low | 0;
  this.high = high | 0;
  this.unsigned = !!unsigned;
}
Long.prototype.__isLong__;
Object.defineProperty(Long.prototype, "__isLong__", { value: true });
function isLong(obj) {
  return (obj && obj["__isLong__"]) === true;
}
function ctz32(value) {
  var c = Math.clz32(value & -value);
  return value ? 31 - c : c;
}
Long.isLong = isLong;
var INT_CACHE = {};
var UINT_CACHE = {};
function fromInt(value, unsigned) {
  var obj, cachedObj, cache;
  if (unsigned) {
    value >>>= 0;
    if (cache = 0 <= value && value < 256) {
      cachedObj = UINT_CACHE[value];
      if (cachedObj) return cachedObj;
    }
    obj = fromBits(value, 0, true);
    if (cache) UINT_CACHE[value] = obj;
    return obj;
  } else {
    value |= 0;
    if (cache = -128 <= value && value < 128) {
      cachedObj = INT_CACHE[value];
      if (cachedObj) return cachedObj;
    }
    obj = fromBits(value, value < 0 ? -1 : 0, false);
    if (cache) INT_CACHE[value] = obj;
    return obj;
  }
}
Long.fromInt = fromInt;
function fromNumber(value, unsigned) {
  if (isNaN(value)) return unsigned ? UZERO : ZERO;
  if (unsigned) {
    if (value < 0) return UZERO;
    if (value >= TWO_PWR_64_DBL) return MAX_UNSIGNED_VALUE;
  } else {
    if (value <= -TWO_PWR_63_DBL) return MIN_VALUE;
    if (value + 1 >= TWO_PWR_63_DBL) return MAX_VALUE;
  }
  if (value < 0) return fromNumber(-value, unsigned).neg();
  return fromBits(
    value % TWO_PWR_32_DBL | 0,
    value / TWO_PWR_32_DBL | 0,
    unsigned
  );
}
Long.fromNumber = fromNumber;
function fromBits(lowBits, highBits, unsigned) {
  return new Long(lowBits, highBits, unsigned);
}
Long.fromBits = fromBits;
var pow_dbl = Math.pow;
function fromString(str, unsigned, radix) {
  if (str.length === 0) throw Error("empty string");
  if (typeof unsigned === "number") {
    radix = unsigned;
    unsigned = false;
  } else {
    unsigned = !!unsigned;
  }
  if (str === "NaN" || str === "Infinity" || str === "+Infinity" || str === "-Infinity")
    return unsigned ? UZERO : ZERO;
  radix = radix || 10;
  if (radix < 2 || 36 < radix) throw RangeError("radix");
  var p;
  if ((p = str.indexOf("-")) > 0) throw Error("interior hyphen");
  else if (p === 0) {
    return fromString(str.substring(1), unsigned, radix).neg();
  }
  var radixToPower = fromNumber(pow_dbl(radix, 8));
  var result = ZERO;
  for (var i = 0; i < str.length; i += 8) {
    var size = Math.min(8, str.length - i), value = parseInt(str.substring(i, i + size), radix);
    if (size < 8) {
      var power = fromNumber(pow_dbl(radix, size));
      result = result.mul(power).add(fromNumber(value));
    } else {
      result = result.mul(radixToPower);
      result = result.add(fromNumber(value));
    }
  }
  result.unsigned = unsigned;
  return result;
}
Long.fromString = fromString;
function fromValue(val, unsigned) {
  if (typeof val === "number") return fromNumber(val, unsigned);
  if (typeof val === "string") return fromString(val, unsigned);
  return fromBits(
    val.low,
    val.high,
    typeof unsigned === "boolean" ? unsigned : val.unsigned
  );
}
Long.fromValue = fromValue;
var TWO_PWR_16_DBL = 1 << 16;
var TWO_PWR_24_DBL = 1 << 24;
var TWO_PWR_32_DBL = TWO_PWR_16_DBL * TWO_PWR_16_DBL;
var TWO_PWR_64_DBL = TWO_PWR_32_DBL * TWO_PWR_32_DBL;
var TWO_PWR_63_DBL = TWO_PWR_64_DBL / 2;
var TWO_PWR_24 = fromInt(TWO_PWR_24_DBL);
var ZERO = fromInt(0);
Long.ZERO = ZERO;
var UZERO = fromInt(0, true);
Long.UZERO = UZERO;
var ONE = fromInt(1);
Long.ONE = ONE;
var UONE = fromInt(1, true);
Long.UONE = UONE;
var NEG_ONE = fromInt(-1);
Long.NEG_ONE = NEG_ONE;
var MAX_VALUE = fromBits(4294967295 | 0, 2147483647 | 0, false);
Long.MAX_VALUE = MAX_VALUE;
var MAX_UNSIGNED_VALUE = fromBits(4294967295 | 0, 4294967295 | 0, true);
Long.MAX_UNSIGNED_VALUE = MAX_UNSIGNED_VALUE;
var MIN_VALUE = fromBits(0, 2147483648 | 0, false);
Long.MIN_VALUE = MIN_VALUE;
var LongPrototype = Long.prototype;
LongPrototype.toInt = function toInt() {
  return this.unsigned ? this.low >>> 0 : this.low;
};
LongPrototype.toNumber = function toNumber() {
  if (this.unsigned)
    return (this.high >>> 0) * TWO_PWR_32_DBL + (this.low >>> 0);
  return this.high * TWO_PWR_32_DBL + (this.low >>> 0);
};
LongPrototype.toString = function toString(radix) {
  radix = radix || 10;
  if (radix < 2 || 36 < radix) throw RangeError("radix");
  if (this.isZero()) return "0";
  if (this.isNegative()) {
    if (this.eq(MIN_VALUE)) {
      var radixLong = fromNumber(radix), div = this.div(radixLong), rem1 = div.mul(radixLong).sub(this);
      return div.toString(radix) + rem1.toInt().toString(radix);
    } else return "-" + this.neg().toString(radix);
  }
  var radixToPower = fromNumber(pow_dbl(radix, 6), this.unsigned), rem = this;
  var result = "";
  while (true) {
    var remDiv = rem.div(radixToPower), intval = rem.sub(remDiv.mul(radixToPower)).toInt() >>> 0, digits = intval.toString(radix);
    rem = remDiv;
    if (rem.isZero()) return digits + result;
    else {
      while (digits.length < 6) digits = "0" + digits;
      result = "" + digits + result;
    }
  }
};
LongPrototype.getHighBits = function getHighBits() {
  return this.high;
};
LongPrototype.getHighBitsUnsigned = function getHighBitsUnsigned() {
  return this.high >>> 0;
};
LongPrototype.getLowBits = function getLowBits() {
  return this.low;
};
LongPrototype.getLowBitsUnsigned = function getLowBitsUnsigned() {
  return this.low >>> 0;
};
LongPrototype.getNumBitsAbs = function getNumBitsAbs() {
  if (this.isNegative())
    return this.eq(MIN_VALUE) ? 64 : this.neg().getNumBitsAbs();
  var val = this.high != 0 ? this.high : this.low;
  for (var bit = 31; bit > 0; bit--) if ((val & 1 << bit) != 0) break;
  return this.high != 0 ? bit + 33 : bit + 1;
};
LongPrototype.isSafeInteger = function isSafeInteger() {
  var top11Bits = this.high >> 21;
  if (!top11Bits) return true;
  if (this.unsigned) return false;
  return top11Bits === -1 && !(this.low === 0 && this.high === -2097152);
};
LongPrototype.isZero = function isZero() {
  return this.high === 0 && this.low === 0;
};
LongPrototype.eqz = LongPrototype.isZero;
LongPrototype.isNegative = function isNegative() {
  return !this.unsigned && this.high < 0;
};
LongPrototype.isPositive = function isPositive() {
  return this.unsigned || this.high >= 0;
};
LongPrototype.isOdd = function isOdd() {
  return (this.low & 1) === 1;
};
LongPrototype.isEven = function isEven() {
  return (this.low & 1) === 0;
};
LongPrototype.equals = function equals(other) {
  if (!isLong(other)) other = fromValue(other);
  if (this.unsigned !== other.unsigned && this.high >>> 31 === 1 && other.high >>> 31 === 1)
    return false;
  return this.high === other.high && this.low === other.low;
};
LongPrototype.eq = LongPrototype.equals;
LongPrototype.notEquals = function notEquals(other) {
  return !this.eq(
    /* validates */
    other
  );
};
LongPrototype.neq = LongPrototype.notEquals;
LongPrototype.ne = LongPrototype.notEquals;
LongPrototype.lessThan = function lessThan(other) {
  return this.comp(
    /* validates */
    other
  ) < 0;
};
LongPrototype.lt = LongPrototype.lessThan;
LongPrototype.lessThanOrEqual = function lessThanOrEqual(other) {
  return this.comp(
    /* validates */
    other
  ) <= 0;
};
LongPrototype.lte = LongPrototype.lessThanOrEqual;
LongPrototype.le = LongPrototype.lessThanOrEqual;
LongPrototype.greaterThan = function greaterThan(other) {
  return this.comp(
    /* validates */
    other
  ) > 0;
};
LongPrototype.gt = LongPrototype.greaterThan;
LongPrototype.greaterThanOrEqual = function greaterThanOrEqual(other) {
  return this.comp(
    /* validates */
    other
  ) >= 0;
};
LongPrototype.gte = LongPrototype.greaterThanOrEqual;
LongPrototype.ge = LongPrototype.greaterThanOrEqual;
LongPrototype.compare = function compare(other) {
  if (!isLong(other)) other = fromValue(other);
  if (this.eq(other)) return 0;
  var thisNeg = this.isNegative(), otherNeg = other.isNegative();
  if (thisNeg && !otherNeg) return -1;
  if (!thisNeg && otherNeg) return 1;
  if (!this.unsigned) return this.sub(other).isNegative() ? -1 : 1;
  return other.high >>> 0 > this.high >>> 0 || other.high === this.high && other.low >>> 0 > this.low >>> 0 ? -1 : 1;
};
LongPrototype.comp = LongPrototype.compare;
LongPrototype.negate = function negate() {
  if (!this.unsigned && this.eq(MIN_VALUE)) return MIN_VALUE;
  return this.not().add(ONE);
};
LongPrototype.neg = LongPrototype.negate;
LongPrototype.add = function add(addend) {
  if (!isLong(addend)) addend = fromValue(addend);
  var a48 = this.high >>> 16;
  var a32 = this.high & 65535;
  var a16 = this.low >>> 16;
  var a00 = this.low & 65535;
  var b48 = addend.high >>> 16;
  var b32 = addend.high & 65535;
  var b16 = addend.low >>> 16;
  var b00 = addend.low & 65535;
  var c48 = 0, c32 = 0, c16 = 0, c00 = 0;
  c00 += a00 + b00;
  c16 += c00 >>> 16;
  c00 &= 65535;
  c16 += a16 + b16;
  c32 += c16 >>> 16;
  c16 &= 65535;
  c32 += a32 + b32;
  c48 += c32 >>> 16;
  c32 &= 65535;
  c48 += a48 + b48;
  c48 &= 65535;
  return fromBits(c16 << 16 | c00, c48 << 16 | c32, this.unsigned);
};
LongPrototype.subtract = function subtract(subtrahend) {
  if (!isLong(subtrahend)) subtrahend = fromValue(subtrahend);
  return this.add(subtrahend.neg());
};
LongPrototype.sub = LongPrototype.subtract;
LongPrototype.multiply = function multiply(multiplier) {
  if (this.isZero()) return this;
  if (!isLong(multiplier)) multiplier = fromValue(multiplier);
  if (wasm) {
    var low = wasm["mul"](this.low, this.high, multiplier.low, multiplier.high);
    return fromBits(low, wasm["get_high"](), this.unsigned);
  }
  if (multiplier.isZero()) return this.unsigned ? UZERO : ZERO;
  if (this.eq(MIN_VALUE)) return multiplier.isOdd() ? MIN_VALUE : ZERO;
  if (multiplier.eq(MIN_VALUE)) return this.isOdd() ? MIN_VALUE : ZERO;
  if (this.isNegative()) {
    if (multiplier.isNegative()) return this.neg().mul(multiplier.neg());
    else return this.neg().mul(multiplier).neg();
  } else if (multiplier.isNegative()) return this.mul(multiplier.neg()).neg();
  if (this.lt(TWO_PWR_24) && multiplier.lt(TWO_PWR_24))
    return fromNumber(this.toNumber() * multiplier.toNumber(), this.unsigned);
  var a48 = this.high >>> 16;
  var a32 = this.high & 65535;
  var a16 = this.low >>> 16;
  var a00 = this.low & 65535;
  var b48 = multiplier.high >>> 16;
  var b32 = multiplier.high & 65535;
  var b16 = multiplier.low >>> 16;
  var b00 = multiplier.low & 65535;
  var c48 = 0, c32 = 0, c16 = 0, c00 = 0;
  c00 += a00 * b00;
  c16 += c00 >>> 16;
  c00 &= 65535;
  c16 += a16 * b00;
  c32 += c16 >>> 16;
  c16 &= 65535;
  c16 += a00 * b16;
  c32 += c16 >>> 16;
  c16 &= 65535;
  c32 += a32 * b00;
  c48 += c32 >>> 16;
  c32 &= 65535;
  c32 += a16 * b16;
  c48 += c32 >>> 16;
  c32 &= 65535;
  c32 += a00 * b32;
  c48 += c32 >>> 16;
  c32 &= 65535;
  c48 += a48 * b00 + a32 * b16 + a16 * b32 + a00 * b48;
  c48 &= 65535;
  return fromBits(c16 << 16 | c00, c48 << 16 | c32, this.unsigned);
};
LongPrototype.mul = LongPrototype.multiply;
LongPrototype.divide = function divide(divisor) {
  if (!isLong(divisor)) divisor = fromValue(divisor);
  if (divisor.isZero()) throw Error("division by zero");
  if (wasm) {
    if (!this.unsigned && this.high === -2147483648 && divisor.low === -1 && divisor.high === -1) {
      return this;
    }
    var low = (this.unsigned ? wasm["div_u"] : wasm["div_s"])(
      this.low,
      this.high,
      divisor.low,
      divisor.high
    );
    return fromBits(low, wasm["get_high"](), this.unsigned);
  }
  if (this.isZero()) return this.unsigned ? UZERO : ZERO;
  var approx, rem, res2;
  if (!this.unsigned) {
    if (this.eq(MIN_VALUE)) {
      if (divisor.eq(ONE) || divisor.eq(NEG_ONE))
        return MIN_VALUE;
      else if (divisor.eq(MIN_VALUE)) return ONE;
      else {
        var halfThis = this.shr(1);
        approx = halfThis.div(divisor).shl(1);
        if (approx.eq(ZERO)) {
          return divisor.isNegative() ? ONE : NEG_ONE;
        } else {
          rem = this.sub(divisor.mul(approx));
          res2 = approx.add(rem.div(divisor));
          return res2;
        }
      }
    } else if (divisor.eq(MIN_VALUE)) return this.unsigned ? UZERO : ZERO;
    if (this.isNegative()) {
      if (divisor.isNegative()) return this.neg().div(divisor.neg());
      return this.neg().div(divisor).neg();
    } else if (divisor.isNegative()) return this.div(divisor.neg()).neg();
    res2 = ZERO;
  } else {
    if (!divisor.unsigned) divisor = divisor.toUnsigned();
    if (divisor.gt(this)) return UZERO;
    if (divisor.gt(this.shru(1)))
      return UONE;
    res2 = UZERO;
  }
  rem = this;
  while (rem.gte(divisor)) {
    approx = Math.max(1, Math.floor(rem.toNumber() / divisor.toNumber()));
    var log2 = Math.ceil(Math.log(approx) / Math.LN2), delta = log2 <= 48 ? 1 : pow_dbl(2, log2 - 48), approxRes = fromNumber(approx), approxRem = approxRes.mul(divisor);
    while (approxRem.isNegative() || approxRem.gt(rem)) {
      approx -= delta;
      approxRes = fromNumber(approx, this.unsigned);
      approxRem = approxRes.mul(divisor);
    }
    if (approxRes.isZero()) approxRes = ONE;
    res2 = res2.add(approxRes);
    rem = rem.sub(approxRem);
  }
  return res2;
};
LongPrototype.div = LongPrototype.divide;
LongPrototype.modulo = function modulo(divisor) {
  if (!isLong(divisor)) divisor = fromValue(divisor);
  if (wasm) {
    var low = (this.unsigned ? wasm["rem_u"] : wasm["rem_s"])(
      this.low,
      this.high,
      divisor.low,
      divisor.high
    );
    return fromBits(low, wasm["get_high"](), this.unsigned);
  }
  return this.sub(this.div(divisor).mul(divisor));
};
LongPrototype.mod = LongPrototype.modulo;
LongPrototype.rem = LongPrototype.modulo;
LongPrototype.not = function not() {
  return fromBits(~this.low, ~this.high, this.unsigned);
};
LongPrototype.countLeadingZeros = function countLeadingZeros() {
  return this.high ? Math.clz32(this.high) : Math.clz32(this.low) + 32;
};
LongPrototype.clz = LongPrototype.countLeadingZeros;
LongPrototype.countTrailingZeros = function countTrailingZeros() {
  return this.low ? ctz32(this.low) : ctz32(this.high) + 32;
};
LongPrototype.ctz = LongPrototype.countTrailingZeros;
LongPrototype.and = function and(other) {
  if (!isLong(other)) other = fromValue(other);
  return fromBits(this.low & other.low, this.high & other.high, this.unsigned);
};
LongPrototype.or = function or(other) {
  if (!isLong(other)) other = fromValue(other);
  return fromBits(this.low | other.low, this.high | other.high, this.unsigned);
};
LongPrototype.xor = function xor(other) {
  if (!isLong(other)) other = fromValue(other);
  return fromBits(this.low ^ other.low, this.high ^ other.high, this.unsigned);
};
LongPrototype.shiftLeft = function shiftLeft(numBits) {
  if (isLong(numBits)) numBits = numBits.toInt();
  if ((numBits &= 63) === 0) return this;
  else if (numBits < 32)
    return fromBits(
      this.low << numBits,
      this.high << numBits | this.low >>> 32 - numBits,
      this.unsigned
    );
  else return fromBits(0, this.low << numBits - 32, this.unsigned);
};
LongPrototype.shl = LongPrototype.shiftLeft;
LongPrototype.shiftRight = function shiftRight(numBits) {
  if (isLong(numBits)) numBits = numBits.toInt();
  if ((numBits &= 63) === 0) return this;
  else if (numBits < 32)
    return fromBits(
      this.low >>> numBits | this.high << 32 - numBits,
      this.high >> numBits,
      this.unsigned
    );
  else
    return fromBits(
      this.high >> numBits - 32,
      this.high >= 0 ? 0 : -1,
      this.unsigned
    );
};
LongPrototype.shr = LongPrototype.shiftRight;
LongPrototype.shiftRightUnsigned = function shiftRightUnsigned(numBits) {
  if (isLong(numBits)) numBits = numBits.toInt();
  if ((numBits &= 63) === 0) return this;
  if (numBits < 32)
    return fromBits(
      this.low >>> numBits | this.high << 32 - numBits,
      this.high >>> numBits,
      this.unsigned
    );
  if (numBits === 32) return fromBits(this.high, 0, this.unsigned);
  return fromBits(this.high >>> numBits - 32, 0, this.unsigned);
};
LongPrototype.shru = LongPrototype.shiftRightUnsigned;
LongPrototype.shr_u = LongPrototype.shiftRightUnsigned;
LongPrototype.rotateLeft = function rotateLeft(numBits) {
  var b;
  if (isLong(numBits)) numBits = numBits.toInt();
  if ((numBits &= 63) === 0) return this;
  if (numBits === 32) return fromBits(this.high, this.low, this.unsigned);
  if (numBits < 32) {
    b = 32 - numBits;
    return fromBits(
      this.low << numBits | this.high >>> b,
      this.high << numBits | this.low >>> b,
      this.unsigned
    );
  }
  numBits -= 32;
  b = 32 - numBits;
  return fromBits(
    this.high << numBits | this.low >>> b,
    this.low << numBits | this.high >>> b,
    this.unsigned
  );
};
LongPrototype.rotl = LongPrototype.rotateLeft;
LongPrototype.rotateRight = function rotateRight(numBits) {
  var b;
  if (isLong(numBits)) numBits = numBits.toInt();
  if ((numBits &= 63) === 0) return this;
  if (numBits === 32) return fromBits(this.high, this.low, this.unsigned);
  if (numBits < 32) {
    b = 32 - numBits;
    return fromBits(
      this.high << b | this.low >>> numBits,
      this.low << b | this.high >>> numBits,
      this.unsigned
    );
  }
  numBits -= 32;
  b = 32 - numBits;
  return fromBits(
    this.low << b | this.high >>> numBits,
    this.high << b | this.low >>> numBits,
    this.unsigned
  );
};
LongPrototype.rotr = LongPrototype.rotateRight;
LongPrototype.toSigned = function toSigned() {
  if (!this.unsigned) return this;
  return fromBits(this.low, this.high, false);
};
LongPrototype.toUnsigned = function toUnsigned() {
  if (this.unsigned) return this;
  return fromBits(this.low, this.high, true);
};
LongPrototype.toBytes = function toBytes(le) {
  return le ? this.toBytesLE() : this.toBytesBE();
};
LongPrototype.toBytesLE = function toBytesLE() {
  var hi = this.high, lo = this.low;
  return [
    lo & 255,
    lo >>> 8 & 255,
    lo >>> 16 & 255,
    lo >>> 24,
    hi & 255,
    hi >>> 8 & 255,
    hi >>> 16 & 255,
    hi >>> 24
  ];
};
LongPrototype.toBytesBE = function toBytesBE() {
  var hi = this.high, lo = this.low;
  return [
    hi >>> 24,
    hi >>> 16 & 255,
    hi >>> 8 & 255,
    hi & 255,
    lo >>> 24,
    lo >>> 16 & 255,
    lo >>> 8 & 255,
    lo & 255
  ];
};
Long.fromBytes = function fromBytes(bytes, unsigned, le) {
  return le ? Long.fromBytesLE(bytes, unsigned) : Long.fromBytesBE(bytes, unsigned);
};
Long.fromBytesLE = function fromBytesLE(bytes, unsigned) {
  return new Long(
    bytes[0] | bytes[1] << 8 | bytes[2] << 16 | bytes[3] << 24,
    bytes[4] | bytes[5] << 8 | bytes[6] << 16 | bytes[7] << 24,
    unsigned
  );
};
Long.fromBytesBE = function fromBytesBE(bytes, unsigned) {
  return new Long(
    bytes[4] << 24 | bytes[5] << 16 | bytes[6] << 8 | bytes[7],
    bytes[0] << 24 | bytes[1] << 16 | bytes[2] << 8 | bytes[3],
    unsigned
  );
};
if (typeof BigInt === "function") {
  Long.fromBigInt = function fromBigInt(value, unsigned) {
    var lowBits = Number(BigInt.asIntN(32, value));
    var highBits = Number(BigInt.asIntN(32, value >> BigInt(32)));
    return fromBits(lowBits, highBits, unsigned);
  };
  Long.fromValue = function fromValueWithBigInt(value, unsigned) {
    if (typeof value === "bigint") return Long.fromBigInt(value, unsigned);
    return fromValue(value, unsigned);
  };
  LongPrototype.toBigInt = function toBigInt() {
    var lowBigInt = BigInt(this.low >>> 0);
    var highBigInt = BigInt(this.unsigned ? this.high >>> 0 : this.high);
    return highBigInt << BigInt(32) | lowBigInt;
  };
}
var long_default = Long;

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/avatar_shape.gen.js
var import_minimal17 = __toESM(require_minimal2());
function createBasePBAvatarShape() {
  return {
    id: "",
    name: void 0,
    bodyShape: void 0,
    skinColor: void 0,
    hairColor: void 0,
    eyeColor: void 0,
    expressionTriggerId: void 0,
    expressionTriggerTimestamp: void 0,
    talking: void 0,
    wearables: [],
    emotes: [],
    showOnlyWearables: void 0,
    forceRender: []
  };
}
var PBAvatarShape;
(function(PBAvatarShape2) {
  function encode(message, writer = import_minimal17.default.Writer.create()) {
    if (message.id !== "") {
      writer.uint32(10).string(message.id);
    }
    if (message.name !== void 0) {
      writer.uint32(18).string(message.name);
    }
    if (message.bodyShape !== void 0) {
      writer.uint32(26).string(message.bodyShape);
    }
    if (message.skinColor !== void 0) {
      Color32.encode(message.skinColor, writer.uint32(34).fork()).ldelim();
    }
    if (message.hairColor !== void 0) {
      Color32.encode(message.hairColor, writer.uint32(42).fork()).ldelim();
    }
    if (message.eyeColor !== void 0) {
      Color32.encode(message.eyeColor, writer.uint32(50).fork()).ldelim();
    }
    if (message.expressionTriggerId !== void 0) {
      writer.uint32(58).string(message.expressionTriggerId);
    }
    if (message.expressionTriggerTimestamp !== void 0) {
      writer.uint32(64).int64(message.expressionTriggerTimestamp);
    }
    if (message.talking !== void 0) {
      writer.uint32(72).bool(message.talking);
    }
    for (const v of message.wearables) {
      writer.uint32(82).string(v);
    }
    for (const v of message.emotes) {
      writer.uint32(90).string(v);
    }
    if (message.showOnlyWearables !== void 0) {
      writer.uint32(96).bool(message.showOnlyWearables);
    }
    for (const v of message.forceRender) {
      writer.uint32(106).string(v);
    }
    return writer;
  }
  PBAvatarShape2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal17.default.Reader ? input : import_minimal17.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBAvatarShape();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.id = reader.string();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.name = reader.string();
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.bodyShape = reader.string();
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.skinColor = Color32.decode(reader, reader.uint32());
          continue;
        case 5:
          if (tag !== 42) {
            break;
          }
          message.hairColor = Color32.decode(reader, reader.uint32());
          continue;
        case 6:
          if (tag !== 50) {
            break;
          }
          message.eyeColor = Color32.decode(reader, reader.uint32());
          continue;
        case 7:
          if (tag !== 58) {
            break;
          }
          message.expressionTriggerId = reader.string();
          continue;
        case 8:
          if (tag !== 64) {
            break;
          }
          message.expressionTriggerTimestamp = longToNumber(reader.int64());
          continue;
        case 9:
          if (tag !== 72) {
            break;
          }
          message.talking = reader.bool();
          continue;
        case 10:
          if (tag !== 82) {
            break;
          }
          message.wearables.push(reader.string());
          continue;
        case 11:
          if (tag !== 90) {
            break;
          }
          message.emotes.push(reader.string());
          continue;
        case 12:
          if (tag !== 96) {
            break;
          }
          message.showOnlyWearables = reader.bool();
          continue;
        case 13:
          if (tag !== 106) {
            break;
          }
          message.forceRender.push(reader.string());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBAvatarShape2.decode = decode;
})(PBAvatarShape || (PBAvatarShape = {}));
var tsProtoGlobalThis = (() => {
  if (typeof globalThis !== "undefined") {
    return globalThis;
  }
  if (typeof self !== "undefined") {
    return self;
  }
  if (typeof window !== "undefined") {
    return window;
  }
  if (typeof global !== "undefined") {
    return global;
  }
  throw "Unable to locate global object";
})();
function longToNumber(long) {
  if (long.gt(Number.MAX_SAFE_INTEGER)) {
    throw new tsProtoGlobalThis.Error("Value is larger than Number.MAX_SAFE_INTEGER");
  }
  return long.toNumber();
}
if (import_minimal17.default.util.Long !== long_default) {
  import_minimal17.default.util.Long = long_default;
  import_minimal17.default.configure();
}

// node_modules/@dcl/ecs/dist/components/generated/AvatarShape.gen.js
var AvatarShapeSchema = {
  COMPONENT_ID: 1080,
  serialize(value, builder) {
    const writer = PBAvatarShape.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBAvatarShape.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBAvatarShape.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBAvatarShape"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/billboard.gen.js
var import_minimal18 = __toESM(require_minimal2());
var BillboardMode2;
(function(BillboardMode3) {
  BillboardMode3[BillboardMode3["BM_NONE"] = 0] = "BM_NONE";
  BillboardMode3[BillboardMode3["BM_X"] = 1] = "BM_X";
  BillboardMode3[BillboardMode3["BM_Y"] = 2] = "BM_Y";
  BillboardMode3[BillboardMode3["BM_Z"] = 4] = "BM_Z";
  BillboardMode3[BillboardMode3["BM_ALL"] = 7] = "BM_ALL";
})(BillboardMode2 || (BillboardMode2 = {}));
function createBasePBBillboard() {
  return { billboardMode: void 0, targetEntity: void 0 };
}
var PBBillboard;
(function(PBBillboard2) {
  function encode(message, writer = import_minimal18.default.Writer.create()) {
    if (message.billboardMode !== void 0) {
      writer.uint32(8).int32(message.billboardMode);
    }
    if (message.targetEntity !== void 0) {
      writer.uint32(16).uint32(message.targetEntity);
    }
    return writer;
  }
  PBBillboard2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal18.default.Reader ? input : import_minimal18.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBBillboard();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.billboardMode = reader.int32();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.targetEntity = reader.uint32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBBillboard2.decode = decode;
})(PBBillboard || (PBBillboard = {}));

// node_modules/@dcl/ecs/dist/components/generated/Billboard.gen.js
var BillboardSchema = {
  COMPONENT_ID: 1090,
  serialize(value, builder) {
    const writer = PBBillboard.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBBillboard.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBBillboard.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBBillboard"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/camera_layer.gen.js
var import_minimal19 = __toESM(require_minimal2());
function createBasePBCameraLayer() {
  return {
    layer: 0,
    directionalLight: void 0,
    showAvatars: void 0,
    showSkybox: void 0,
    showFog: void 0,
    ambientColorOverride: void 0,
    ambientBrightnessOverride: void 0
  };
}
var PBCameraLayer;
(function(PBCameraLayer2) {
  function encode(message, writer = import_minimal19.default.Writer.create()) {
    if (message.layer !== 0) {
      writer.uint32(8).uint32(message.layer);
    }
    if (message.directionalLight !== void 0) {
      writer.uint32(16).bool(message.directionalLight);
    }
    if (message.showAvatars !== void 0) {
      writer.uint32(24).bool(message.showAvatars);
    }
    if (message.showSkybox !== void 0) {
      writer.uint32(32).bool(message.showSkybox);
    }
    if (message.showFog !== void 0) {
      writer.uint32(40).bool(message.showFog);
    }
    if (message.ambientColorOverride !== void 0) {
      Color32.encode(message.ambientColorOverride, writer.uint32(50).fork()).ldelim();
    }
    if (message.ambientBrightnessOverride !== void 0) {
      writer.uint32(61).float(message.ambientBrightnessOverride);
    }
    return writer;
  }
  PBCameraLayer2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal19.default.Reader ? input : import_minimal19.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBCameraLayer();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.layer = reader.uint32();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.directionalLight = reader.bool();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.showAvatars = reader.bool();
          continue;
        case 4:
          if (tag !== 32) {
            break;
          }
          message.showSkybox = reader.bool();
          continue;
        case 5:
          if (tag !== 40) {
            break;
          }
          message.showFog = reader.bool();
          continue;
        case 6:
          if (tag !== 50) {
            break;
          }
          message.ambientColorOverride = Color32.decode(reader, reader.uint32());
          continue;
        case 7:
          if (tag !== 61) {
            break;
          }
          message.ambientBrightnessOverride = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBCameraLayer2.decode = decode;
})(PBCameraLayer || (PBCameraLayer = {}));

// node_modules/@dcl/ecs/dist/components/generated/CameraLayer.gen.js
var CameraLayerSchema = {
  COMPONENT_ID: 1503,
  serialize(value, builder) {
    const writer = PBCameraLayer.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBCameraLayer.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBCameraLayer.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBCameraLayer"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/camera_layers.gen.js
var import_minimal20 = __toESM(require_minimal2());
function createBasePBCameraLayers() {
  return { layers: [] };
}
var PBCameraLayers;
(function(PBCameraLayers2) {
  function encode(message, writer = import_minimal20.default.Writer.create()) {
    writer.uint32(10).fork();
    for (const v of message.layers) {
      writer.uint32(v);
    }
    writer.ldelim();
    return writer;
  }
  PBCameraLayers2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal20.default.Reader ? input : import_minimal20.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBCameraLayers();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag === 8) {
            message.layers.push(reader.uint32());
            continue;
          }
          if (tag === 10) {
            const end2 = reader.uint32() + reader.pos;
            while (reader.pos < end2) {
              message.layers.push(reader.uint32());
            }
            continue;
          }
          break;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBCameraLayers2.decode = decode;
})(PBCameraLayers || (PBCameraLayers = {}));

// node_modules/@dcl/ecs/dist/components/generated/CameraLayers.gen.js
var CameraLayersSchema = {
  COMPONENT_ID: 1208,
  serialize(value, builder) {
    const writer = PBCameraLayers.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBCameraLayers.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBCameraLayers.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBCameraLayers"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/camera_mode.gen.js
var import_minimal21 = __toESM(require_minimal2());
function createBasePBCameraMode() {
  return { mode: 0 };
}
var PBCameraMode;
(function(PBCameraMode2) {
  function encode(message, writer = import_minimal21.default.Writer.create()) {
    if (message.mode !== 0) {
      writer.uint32(8).int32(message.mode);
    }
    return writer;
  }
  PBCameraMode2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal21.default.Reader ? input : import_minimal21.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBCameraMode();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.mode = reader.int32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBCameraMode2.decode = decode;
})(PBCameraMode || (PBCameraMode = {}));

// node_modules/@dcl/ecs/dist/components/generated/CameraMode.gen.js
var CameraModeSchema = {
  COMPONENT_ID: 1072,
  serialize(value, builder) {
    const writer = PBCameraMode.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBCameraMode.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBCameraMode.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBCameraMode"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/camera_mode_area.gen.js
var import_minimal22 = __toESM(require_minimal2());
function createBasePBCameraModeArea() {
  return { area: void 0, mode: 0, cinematicSettings: void 0, useColliderRange: void 0 };
}
var PBCameraModeArea;
(function(PBCameraModeArea2) {
  function encode(message, writer = import_minimal22.default.Writer.create()) {
    if (message.area !== void 0) {
      Vector32.encode(message.area, writer.uint32(10).fork()).ldelim();
    }
    if (message.mode !== 0) {
      writer.uint32(16).int32(message.mode);
    }
    if (message.cinematicSettings !== void 0) {
      CinematicSettings.encode(message.cinematicSettings, writer.uint32(26).fork()).ldelim();
    }
    if (message.useColliderRange !== void 0) {
      writer.uint32(32).bool(message.useColliderRange);
    }
    return writer;
  }
  PBCameraModeArea2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal22.default.Reader ? input : import_minimal22.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBCameraModeArea();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.area = Vector32.decode(reader, reader.uint32());
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.mode = reader.int32();
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.cinematicSettings = CinematicSettings.decode(reader, reader.uint32());
          continue;
        case 4:
          if (tag !== 32) {
            break;
          }
          message.useColliderRange = reader.bool();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBCameraModeArea2.decode = decode;
})(PBCameraModeArea || (PBCameraModeArea = {}));
function createBaseCinematicSettings() {
  return {
    cameraEntity: 0,
    allowManualRotation: void 0,
    yawRange: void 0,
    pitchRange: void 0,
    rollRange: void 0
  };
}
var CinematicSettings;
(function(CinematicSettings2) {
  function encode(message, writer = import_minimal22.default.Writer.create()) {
    if (message.cameraEntity !== 0) {
      writer.uint32(8).uint32(message.cameraEntity);
    }
    if (message.allowManualRotation !== void 0) {
      writer.uint32(16).bool(message.allowManualRotation);
    }
    if (message.yawRange !== void 0) {
      writer.uint32(29).float(message.yawRange);
    }
    if (message.pitchRange !== void 0) {
      writer.uint32(37).float(message.pitchRange);
    }
    if (message.rollRange !== void 0) {
      writer.uint32(45).float(message.rollRange);
    }
    return writer;
  }
  CinematicSettings2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal22.default.Reader ? input : import_minimal22.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseCinematicSettings();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.cameraEntity = reader.uint32();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.allowManualRotation = reader.bool();
          continue;
        case 3:
          if (tag !== 29) {
            break;
          }
          message.yawRange = reader.float();
          continue;
        case 4:
          if (tag !== 37) {
            break;
          }
          message.pitchRange = reader.float();
          continue;
        case 5:
          if (tag !== 45) {
            break;
          }
          message.rollRange = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  CinematicSettings2.decode = decode;
})(CinematicSettings || (CinematicSettings = {}));

// node_modules/@dcl/ecs/dist/components/generated/CameraModeArea.gen.js
var CameraModeAreaSchema = {
  COMPONENT_ID: 1071,
  serialize(value, builder) {
    const writer = PBCameraModeArea.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBCameraModeArea.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBCameraModeArea.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBCameraModeArea"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/engine_info.gen.js
var import_minimal23 = __toESM(require_minimal2());
function createBasePBEngineInfo() {
  return { frameNumber: 0, totalRuntime: 0, tickNumber: 0, sceneHidden: false, totalRuntimeF64: 0 };
}
var PBEngineInfo;
(function(PBEngineInfo2) {
  function encode(message, writer = import_minimal23.default.Writer.create()) {
    if (message.frameNumber !== 0) {
      writer.uint32(8).uint32(message.frameNumber);
    }
    if (message.totalRuntime !== 0) {
      writer.uint32(21).float(message.totalRuntime);
    }
    if (message.tickNumber !== 0) {
      writer.uint32(24).uint32(message.tickNumber);
    }
    if (message.sceneHidden === true) {
      writer.uint32(32).bool(message.sceneHidden);
    }
    if (message.totalRuntimeF64 !== 0) {
      writer.uint32(41).double(message.totalRuntimeF64);
    }
    return writer;
  }
  PBEngineInfo2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal23.default.Reader ? input : import_minimal23.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBEngineInfo();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.frameNumber = reader.uint32();
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.totalRuntime = reader.float();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.tickNumber = reader.uint32();
          continue;
        case 4:
          if (tag !== 32) {
            break;
          }
          message.sceneHidden = reader.bool();
          continue;
        case 5:
          if (tag !== 41) {
            break;
          }
          message.totalRuntimeF64 = reader.double();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBEngineInfo2.decode = decode;
})(PBEngineInfo || (PBEngineInfo = {}));

// node_modules/@dcl/ecs/dist/components/generated/EngineInfo.gen.js
var EngineInfoSchema = {
  COMPONENT_ID: 1048,
  serialize(value, builder) {
    const writer = PBEngineInfo.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBEngineInfo.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBEngineInfo.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBEngineInfo"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/environment_fog.gen.js
var import_minimal25 = __toESM(require_minimal2());

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/common/gradient.gen.js
var import_minimal24 = __toESM(require_minimal2());
function createBaseColorKey() {
  return { time: 0, color: void 0 };
}
var ColorKey;
(function(ColorKey2) {
  function encode(message, writer = import_minimal24.default.Writer.create()) {
    if (message.time !== 0) {
      writer.uint32(13).float(message.time);
    }
    if (message.color !== void 0) {
      Color42.encode(message.color, writer.uint32(18).fork()).ldelim();
    }
    return writer;
  }
  ColorKey2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal24.default.Reader ? input : import_minimal24.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseColorKey();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.time = reader.float();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.color = Color42.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  ColorKey2.decode = decode;
})(ColorKey || (ColorKey = {}));
function createBaseColorGradient() {
  return { keys: [] };
}
var ColorGradient;
(function(ColorGradient2) {
  function encode(message, writer = import_minimal24.default.Writer.create()) {
    for (const v of message.keys) {
      ColorKey.encode(v, writer.uint32(10).fork()).ldelim();
    }
    return writer;
  }
  ColorGradient2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal24.default.Reader ? input : import_minimal24.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseColorGradient();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.keys.push(ColorKey.decode(reader, reader.uint32()));
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  ColorGradient2.decode = decode;
})(ColorGradient || (ColorGradient = {}));

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/environment_fog.gen.js
function createBasePBEnvironmentFog() {
  return { color: void 0, density: void 0 };
}
var PBEnvironmentFog;
(function(PBEnvironmentFog2) {
  function encode(message, writer = import_minimal25.default.Writer.create()) {
    if (message.color !== void 0) {
      ColorGradient.encode(message.color, writer.uint32(10).fork()).ldelim();
    }
    if (message.density !== void 0) {
      writer.uint32(21).float(message.density);
    }
    return writer;
  }
  PBEnvironmentFog2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal25.default.Reader ? input : import_minimal25.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBEnvironmentFog();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.color = ColorGradient.decode(reader, reader.uint32());
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.density = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBEnvironmentFog2.decode = decode;
})(PBEnvironmentFog || (PBEnvironmentFog = {}));

// node_modules/@dcl/ecs/dist/components/generated/EnvironmentFog.gen.js
var EnvironmentFogSchema = {
  COMPONENT_ID: 1225,
  serialize(value, builder) {
    const writer = PBEnvironmentFog.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBEnvironmentFog.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBEnvironmentFog.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBEnvironmentFog"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/explorer_item_purchase_result.gen.js
var import_minimal26 = __toESM(require_minimal2());
function createBasePBExplorerItemPurchaseResult() {
  return { urn: "", timestamp: 0, requestId: 0, status: void 0 };
}
var PBExplorerItemPurchaseResult;
(function(PBExplorerItemPurchaseResult2) {
  function encode(message, writer = import_minimal26.default.Writer.create()) {
    if (message.urn !== "") {
      writer.uint32(10).string(message.urn);
    }
    if (message.timestamp !== 0) {
      writer.uint32(16).uint32(message.timestamp);
    }
    if (message.requestId !== 0) {
      writer.uint32(24).uint32(message.requestId);
    }
    switch (message.status?.$case) {
      case "purchased":
        PBExplorerItemPurchaseResult_Purchased.encode(message.status.purchased, writer.uint32(82).fork()).ldelim();
        break;
      case "dismissed":
        PBExplorerItemPurchaseResult_Dismissed.encode(message.status.dismissed, writer.uint32(90).fork()).ldelim();
        break;
      case "failed":
        PBExplorerItemPurchaseResult_Failed.encode(message.status.failed, writer.uint32(98).fork()).ldelim();
        break;
    }
    return writer;
  }
  PBExplorerItemPurchaseResult2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal26.default.Reader ? input : import_minimal26.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBExplorerItemPurchaseResult();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.urn = reader.string();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.timestamp = reader.uint32();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.requestId = reader.uint32();
          continue;
        case 10:
          if (tag !== 82) {
            break;
          }
          message.status = {
            $case: "purchased",
            purchased: PBExplorerItemPurchaseResult_Purchased.decode(reader, reader.uint32())
          };
          continue;
        case 11:
          if (tag !== 90) {
            break;
          }
          message.status = {
            $case: "dismissed",
            dismissed: PBExplorerItemPurchaseResult_Dismissed.decode(reader, reader.uint32())
          };
          continue;
        case 12:
          if (tag !== 98) {
            break;
          }
          message.status = {
            $case: "failed",
            failed: PBExplorerItemPurchaseResult_Failed.decode(reader, reader.uint32())
          };
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBExplorerItemPurchaseResult2.decode = decode;
})(PBExplorerItemPurchaseResult || (PBExplorerItemPurchaseResult = {}));
function createBasePBExplorerItemPurchaseResult_Purchased() {
  return {};
}
var PBExplorerItemPurchaseResult_Purchased;
(function(PBExplorerItemPurchaseResult_Purchased2) {
  function encode(_, writer = import_minimal26.default.Writer.create()) {
    return writer;
  }
  PBExplorerItemPurchaseResult_Purchased2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal26.default.Reader ? input : import_minimal26.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBExplorerItemPurchaseResult_Purchased();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBExplorerItemPurchaseResult_Purchased2.decode = decode;
})(PBExplorerItemPurchaseResult_Purchased || (PBExplorerItemPurchaseResult_Purchased = {}));
function createBasePBExplorerItemPurchaseResult_Dismissed() {
  return {};
}
var PBExplorerItemPurchaseResult_Dismissed;
(function(PBExplorerItemPurchaseResult_Dismissed2) {
  function encode(_, writer = import_minimal26.default.Writer.create()) {
    return writer;
  }
  PBExplorerItemPurchaseResult_Dismissed2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal26.default.Reader ? input : import_minimal26.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBExplorerItemPurchaseResult_Dismissed();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBExplorerItemPurchaseResult_Dismissed2.decode = decode;
})(PBExplorerItemPurchaseResult_Dismissed || (PBExplorerItemPurchaseResult_Dismissed = {}));
function createBasePBExplorerItemPurchaseResult_Failed() {
  return {};
}
var PBExplorerItemPurchaseResult_Failed;
(function(PBExplorerItemPurchaseResult_Failed2) {
  function encode(_, writer = import_minimal26.default.Writer.create()) {
    return writer;
  }
  PBExplorerItemPurchaseResult_Failed2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal26.default.Reader ? input : import_minimal26.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBExplorerItemPurchaseResult_Failed();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBExplorerItemPurchaseResult_Failed2.decode = decode;
})(PBExplorerItemPurchaseResult_Failed || (PBExplorerItemPurchaseResult_Failed = {}));

// node_modules/@dcl/ecs/dist/components/generated/ExplorerItemPurchaseResult.gen.js
var ExplorerItemPurchaseResultSchema = {
  COMPONENT_ID: 1222,
  serialize(value, builder) {
    const writer = PBExplorerItemPurchaseResult.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBExplorerItemPurchaseResult.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBExplorerItemPurchaseResult.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBExplorerItemPurchaseResult"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/explorer_ui_events_result.gen.js
var import_minimal27 = __toESM(require_minimal2());
function createBasePBExplorerUiEventsResult() {
  return { ui: 0, timestamp: 0, requestId: 0, event: void 0 };
}
var PBExplorerUiEventsResult;
(function(PBExplorerUiEventsResult2) {
  function encode(message, writer = import_minimal27.default.Writer.create()) {
    if (message.ui !== 0) {
      writer.uint32(8).int32(message.ui);
    }
    if (message.timestamp !== 0) {
      writer.uint32(16).uint32(message.timestamp);
    }
    if (message.requestId !== 0) {
      writer.uint32(24).uint32(message.requestId);
    }
    switch (message.event?.$case) {
      case "opened":
        PBExplorerUiEventsResult_UiOpened.encode(message.event.opened, writer.uint32(82).fork()).ldelim();
        break;
      case "closed":
        PBExplorerUiEventsResult_UiClosed.encode(message.event.closed, writer.uint32(90).fork()).ldelim();
        break;
    }
    return writer;
  }
  PBExplorerUiEventsResult2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal27.default.Reader ? input : import_minimal27.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBExplorerUiEventsResult();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.ui = reader.int32();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.timestamp = reader.uint32();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.requestId = reader.uint32();
          continue;
        case 10:
          if (tag !== 82) {
            break;
          }
          message.event = {
            $case: "opened",
            opened: PBExplorerUiEventsResult_UiOpened.decode(reader, reader.uint32())
          };
          continue;
        case 11:
          if (tag !== 90) {
            break;
          }
          message.event = {
            $case: "closed",
            closed: PBExplorerUiEventsResult_UiClosed.decode(reader, reader.uint32())
          };
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBExplorerUiEventsResult2.decode = decode;
})(PBExplorerUiEventsResult || (PBExplorerUiEventsResult = {}));
function createBasePBExplorerUiEventsResult_UiOpened() {
  return {};
}
var PBExplorerUiEventsResult_UiOpened;
(function(PBExplorerUiEventsResult_UiOpened2) {
  function encode(_, writer = import_minimal27.default.Writer.create()) {
    return writer;
  }
  PBExplorerUiEventsResult_UiOpened2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal27.default.Reader ? input : import_minimal27.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBExplorerUiEventsResult_UiOpened();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBExplorerUiEventsResult_UiOpened2.decode = decode;
})(PBExplorerUiEventsResult_UiOpened || (PBExplorerUiEventsResult_UiOpened = {}));
function createBasePBExplorerUiEventsResult_UiClosed() {
  return {};
}
var PBExplorerUiEventsResult_UiClosed;
(function(PBExplorerUiEventsResult_UiClosed2) {
  function encode(_, writer = import_minimal27.default.Writer.create()) {
    return writer;
  }
  PBExplorerUiEventsResult_UiClosed2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal27.default.Reader ? input : import_minimal27.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBExplorerUiEventsResult_UiClosed();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBExplorerUiEventsResult_UiClosed2.decode = decode;
})(PBExplorerUiEventsResult_UiClosed || (PBExplorerUiEventsResult_UiClosed = {}));

// node_modules/@dcl/ecs/dist/components/generated/ExplorerUiEventsResult.gen.js
var ExplorerUiEventsResultSchema = {
  COMPONENT_ID: 1220,
  serialize(value, builder) {
    const writer = PBExplorerUiEventsResult.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBExplorerUiEventsResult.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBExplorerUiEventsResult.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBExplorerUiEventsResult"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/gltf_container.gen.js
var import_minimal28 = __toESM(require_minimal2());
function createBasePBGltfContainer() {
  return { src: "", visibleMeshesCollisionMask: void 0, invisibleMeshesCollisionMask: void 0 };
}
var PBGltfContainer;
(function(PBGltfContainer2) {
  function encode(message, writer = import_minimal28.default.Writer.create()) {
    if (message.src !== "") {
      writer.uint32(10).string(message.src);
    }
    if (message.visibleMeshesCollisionMask !== void 0) {
      writer.uint32(32).uint32(message.visibleMeshesCollisionMask);
    }
    if (message.invisibleMeshesCollisionMask !== void 0) {
      writer.uint32(40).uint32(message.invisibleMeshesCollisionMask);
    }
    return writer;
  }
  PBGltfContainer2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal28.default.Reader ? input : import_minimal28.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBGltfContainer();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.src = reader.string();
          continue;
        case 4:
          if (tag !== 32) {
            break;
          }
          message.visibleMeshesCollisionMask = reader.uint32();
          continue;
        case 5:
          if (tag !== 40) {
            break;
          }
          message.invisibleMeshesCollisionMask = reader.uint32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBGltfContainer2.decode = decode;
})(PBGltfContainer || (PBGltfContainer = {}));

// node_modules/@dcl/ecs/dist/components/generated/GltfContainer.gen.js
var GltfContainerSchema = {
  COMPONENT_ID: 1041,
  serialize(value, builder) {
    const writer = PBGltfContainer.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBGltfContainer.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBGltfContainer.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBGltfContainer"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/gltf_container_loading_state.gen.js
var import_minimal29 = __toESM(require_minimal2());
function createBasePBGltfContainerLoadingState() {
  return { currentState: 0, nodePaths: [], meshNames: [], materialNames: [], skinNames: [], animationNames: [] };
}
var PBGltfContainerLoadingState;
(function(PBGltfContainerLoadingState2) {
  function encode(message, writer = import_minimal29.default.Writer.create()) {
    if (message.currentState !== 0) {
      writer.uint32(8).int32(message.currentState);
    }
    for (const v of message.nodePaths) {
      writer.uint32(18).string(v);
    }
    for (const v of message.meshNames) {
      writer.uint32(26).string(v);
    }
    for (const v of message.materialNames) {
      writer.uint32(34).string(v);
    }
    for (const v of message.skinNames) {
      writer.uint32(42).string(v);
    }
    for (const v of message.animationNames) {
      writer.uint32(50).string(v);
    }
    return writer;
  }
  PBGltfContainerLoadingState2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal29.default.Reader ? input : import_minimal29.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBGltfContainerLoadingState();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.currentState = reader.int32();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.nodePaths.push(reader.string());
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.meshNames.push(reader.string());
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.materialNames.push(reader.string());
          continue;
        case 5:
          if (tag !== 42) {
            break;
          }
          message.skinNames.push(reader.string());
          continue;
        case 6:
          if (tag !== 50) {
            break;
          }
          message.animationNames.push(reader.string());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBGltfContainerLoadingState2.decode = decode;
})(PBGltfContainerLoadingState || (PBGltfContainerLoadingState = {}));

// node_modules/@dcl/ecs/dist/components/generated/GltfContainerLoadingState.gen.js
var GltfContainerLoadingStateSchema = {
  COMPONENT_ID: 1049,
  serialize(value, builder) {
    const writer = PBGltfContainerLoadingState.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBGltfContainerLoadingState.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBGltfContainerLoadingState.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBGltfContainerLoadingState"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/gltf_node_modifiers.gen.js
var import_minimal32 = __toESM(require_minimal2());

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/material.gen.js
var import_minimal31 = __toESM(require_minimal2());

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/common/texture.gen.js
var import_minimal30 = __toESM(require_minimal2());
var TextureWrapMode2;
(function(TextureWrapMode3) {
  TextureWrapMode3[TextureWrapMode3["TWM_REPEAT"] = 0] = "TWM_REPEAT";
  TextureWrapMode3[TextureWrapMode3["TWM_CLAMP"] = 1] = "TWM_CLAMP";
  TextureWrapMode3[TextureWrapMode3["TWM_MIRROR"] = 2] = "TWM_MIRROR";
})(TextureWrapMode2 || (TextureWrapMode2 = {}));
var TextureFilterMode2;
(function(TextureFilterMode3) {
  TextureFilterMode3[TextureFilterMode3["TFM_POINT"] = 0] = "TFM_POINT";
  TextureFilterMode3[TextureFilterMode3["TFM_BILINEAR"] = 1] = "TFM_BILINEAR";
  TextureFilterMode3[TextureFilterMode3["TFM_TRILINEAR"] = 2] = "TFM_TRILINEAR";
})(TextureFilterMode2 || (TextureFilterMode2 = {}));
function createBaseTexture() {
  return { src: "", wrapMode: void 0, filterMode: void 0, offset: void 0, tiling: void 0 };
}
var Texture;
(function(Texture2) {
  function encode(message, writer = import_minimal30.default.Writer.create()) {
    if (message.src !== "") {
      writer.uint32(10).string(message.src);
    }
    if (message.wrapMode !== void 0) {
      writer.uint32(16).int32(message.wrapMode);
    }
    if (message.filterMode !== void 0) {
      writer.uint32(24).int32(message.filterMode);
    }
    if (message.offset !== void 0) {
      Vector22.encode(message.offset, writer.uint32(34).fork()).ldelim();
    }
    if (message.tiling !== void 0) {
      Vector22.encode(message.tiling, writer.uint32(42).fork()).ldelim();
    }
    return writer;
  }
  Texture2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal30.default.Reader ? input : import_minimal30.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseTexture();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.src = reader.string();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.wrapMode = reader.int32();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.filterMode = reader.int32();
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.offset = Vector22.decode(reader, reader.uint32());
          continue;
        case 5:
          if (tag !== 42) {
            break;
          }
          message.tiling = Vector22.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  Texture2.decode = decode;
})(Texture || (Texture = {}));
function createBaseAvatarTexture() {
  return { userId: "", wrapMode: void 0, filterMode: void 0 };
}
var AvatarTexture;
(function(AvatarTexture2) {
  function encode(message, writer = import_minimal30.default.Writer.create()) {
    if (message.userId !== "") {
      writer.uint32(10).string(message.userId);
    }
    if (message.wrapMode !== void 0) {
      writer.uint32(16).int32(message.wrapMode);
    }
    if (message.filterMode !== void 0) {
      writer.uint32(24).int32(message.filterMode);
    }
    return writer;
  }
  AvatarTexture2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal30.default.Reader ? input : import_minimal30.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseAvatarTexture();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.userId = reader.string();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.wrapMode = reader.int32();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.filterMode = reader.int32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  AvatarTexture2.decode = decode;
})(AvatarTexture || (AvatarTexture = {}));
function createBaseVideoTexture() {
  return { videoPlayerEntity: 0, wrapMode: void 0, filterMode: void 0 };
}
var VideoTexture;
(function(VideoTexture2) {
  function encode(message, writer = import_minimal30.default.Writer.create()) {
    if (message.videoPlayerEntity !== 0) {
      writer.uint32(8).uint32(message.videoPlayerEntity);
    }
    if (message.wrapMode !== void 0) {
      writer.uint32(16).int32(message.wrapMode);
    }
    if (message.filterMode !== void 0) {
      writer.uint32(24).int32(message.filterMode);
    }
    return writer;
  }
  VideoTexture2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal30.default.Reader ? input : import_minimal30.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseVideoTexture();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.videoPlayerEntity = reader.uint32();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.wrapMode = reader.int32();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.filterMode = reader.int32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  VideoTexture2.decode = decode;
})(VideoTexture || (VideoTexture = {}));
function createBaseUiCanvasTexture() {
  return { uiCanvasEntity: 0, wrapMode: void 0, filterMode: void 0 };
}
var UiCanvasTexture;
(function(UiCanvasTexture2) {
  function encode(message, writer = import_minimal30.default.Writer.create()) {
    if (message.uiCanvasEntity !== 0) {
      writer.uint32(8).uint32(message.uiCanvasEntity);
    }
    if (message.wrapMode !== void 0) {
      writer.uint32(16).int32(message.wrapMode);
    }
    if (message.filterMode !== void 0) {
      writer.uint32(24).int32(message.filterMode);
    }
    return writer;
  }
  UiCanvasTexture2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal30.default.Reader ? input : import_minimal30.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseUiCanvasTexture();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.uiCanvasEntity = reader.uint32();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.wrapMode = reader.int32();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.filterMode = reader.int32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  UiCanvasTexture2.decode = decode;
})(UiCanvasTexture || (UiCanvasTexture = {}));
function createBaseTextureUnion() {
  return { tex: void 0 };
}
var TextureUnion;
(function(TextureUnion2) {
  function encode(message, writer = import_minimal30.default.Writer.create()) {
    switch (message.tex?.$case) {
      case "texture":
        Texture.encode(message.tex.texture, writer.uint32(10).fork()).ldelim();
        break;
      case "avatarTexture":
        AvatarTexture.encode(message.tex.avatarTexture, writer.uint32(18).fork()).ldelim();
        break;
      case "videoTexture":
        VideoTexture.encode(message.tex.videoTexture, writer.uint32(26).fork()).ldelim();
        break;
      case "uiTexture":
        UiCanvasTexture.encode(message.tex.uiTexture, writer.uint32(34).fork()).ldelim();
        break;
    }
    return writer;
  }
  TextureUnion2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal30.default.Reader ? input : import_minimal30.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseTextureUnion();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.tex = { $case: "texture", texture: Texture.decode(reader, reader.uint32()) };
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.tex = { $case: "avatarTexture", avatarTexture: AvatarTexture.decode(reader, reader.uint32()) };
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.tex = { $case: "videoTexture", videoTexture: VideoTexture.decode(reader, reader.uint32()) };
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.tex = { $case: "uiTexture", uiTexture: UiCanvasTexture.decode(reader, reader.uint32()) };
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  TextureUnion2.decode = decode;
})(TextureUnion || (TextureUnion = {}));

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/material.gen.js
var MaterialTransparencyMode2;
(function(MaterialTransparencyMode3) {
  MaterialTransparencyMode3[MaterialTransparencyMode3["MTM_OPAQUE"] = 0] = "MTM_OPAQUE";
  MaterialTransparencyMode3[MaterialTransparencyMode3["MTM_ALPHA_TEST"] = 1] = "MTM_ALPHA_TEST";
  MaterialTransparencyMode3[MaterialTransparencyMode3["MTM_ALPHA_BLEND"] = 2] = "MTM_ALPHA_BLEND";
  MaterialTransparencyMode3[MaterialTransparencyMode3["MTM_ALPHA_TEST_AND_ALPHA_BLEND"] = 3] = "MTM_ALPHA_TEST_AND_ALPHA_BLEND";
  MaterialTransparencyMode3[MaterialTransparencyMode3["MTM_AUTO"] = 4] = "MTM_AUTO";
})(MaterialTransparencyMode2 || (MaterialTransparencyMode2 = {}));
function createBasePBMaterial() {
  return { material: void 0, gltf: void 0 };
}
var PBMaterial;
(function(PBMaterial2) {
  function encode(message, writer = import_minimal31.default.Writer.create()) {
    switch (message.material?.$case) {
      case "unlit":
        PBMaterial_UnlitMaterial.encode(message.material.unlit, writer.uint32(10).fork()).ldelim();
        break;
      case "pbr":
        PBMaterial_PbrMaterial.encode(message.material.pbr, writer.uint32(18).fork()).ldelim();
        break;
    }
    if (message.gltf !== void 0) {
      PBMaterial_GltfMaterial.encode(message.gltf, writer.uint32(26).fork()).ldelim();
    }
    return writer;
  }
  PBMaterial2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal31.default.Reader ? input : import_minimal31.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBMaterial();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.material = { $case: "unlit", unlit: PBMaterial_UnlitMaterial.decode(reader, reader.uint32()) };
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.material = { $case: "pbr", pbr: PBMaterial_PbrMaterial.decode(reader, reader.uint32()) };
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.gltf = PBMaterial_GltfMaterial.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBMaterial2.decode = decode;
})(PBMaterial || (PBMaterial = {}));
function createBasePBMaterial_UnlitMaterial() {
  return {
    texture: void 0,
    alphaTest: void 0,
    castShadows: void 0,
    diffuseColor: void 0,
    alphaTexture: void 0
  };
}
var PBMaterial_UnlitMaterial;
(function(PBMaterial_UnlitMaterial2) {
  function encode(message, writer = import_minimal31.default.Writer.create()) {
    if (message.texture !== void 0) {
      TextureUnion.encode(message.texture, writer.uint32(10).fork()).ldelim();
    }
    if (message.alphaTest !== void 0) {
      writer.uint32(21).float(message.alphaTest);
    }
    if (message.castShadows !== void 0) {
      writer.uint32(24).bool(message.castShadows);
    }
    if (message.diffuseColor !== void 0) {
      Color42.encode(message.diffuseColor, writer.uint32(34).fork()).ldelim();
    }
    if (message.alphaTexture !== void 0) {
      TextureUnion.encode(message.alphaTexture, writer.uint32(42).fork()).ldelim();
    }
    return writer;
  }
  PBMaterial_UnlitMaterial2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal31.default.Reader ? input : import_minimal31.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBMaterial_UnlitMaterial();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.texture = TextureUnion.decode(reader, reader.uint32());
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.alphaTest = reader.float();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.castShadows = reader.bool();
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.diffuseColor = Color42.decode(reader, reader.uint32());
          continue;
        case 5:
          if (tag !== 42) {
            break;
          }
          message.alphaTexture = TextureUnion.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBMaterial_UnlitMaterial2.decode = decode;
})(PBMaterial_UnlitMaterial || (PBMaterial_UnlitMaterial = {}));
function createBasePBMaterial_PbrMaterial() {
  return {
    texture: void 0,
    alphaTest: void 0,
    castShadows: void 0,
    alphaTexture: void 0,
    emissiveTexture: void 0,
    bumpTexture: void 0,
    albedoColor: void 0,
    emissiveColor: void 0,
    reflectivityColor: void 0,
    transparencyMode: void 0,
    metallic: void 0,
    roughness: void 0,
    specularIntensity: void 0,
    emissiveIntensity: void 0,
    directIntensity: void 0
  };
}
var PBMaterial_PbrMaterial;
(function(PBMaterial_PbrMaterial2) {
  function encode(message, writer = import_minimal31.default.Writer.create()) {
    if (message.texture !== void 0) {
      TextureUnion.encode(message.texture, writer.uint32(10).fork()).ldelim();
    }
    if (message.alphaTest !== void 0) {
      writer.uint32(21).float(message.alphaTest);
    }
    if (message.castShadows !== void 0) {
      writer.uint32(24).bool(message.castShadows);
    }
    if (message.alphaTexture !== void 0) {
      TextureUnion.encode(message.alphaTexture, writer.uint32(34).fork()).ldelim();
    }
    if (message.emissiveTexture !== void 0) {
      TextureUnion.encode(message.emissiveTexture, writer.uint32(42).fork()).ldelim();
    }
    if (message.bumpTexture !== void 0) {
      TextureUnion.encode(message.bumpTexture, writer.uint32(50).fork()).ldelim();
    }
    if (message.albedoColor !== void 0) {
      Color42.encode(message.albedoColor, writer.uint32(58).fork()).ldelim();
    }
    if (message.emissiveColor !== void 0) {
      Color32.encode(message.emissiveColor, writer.uint32(66).fork()).ldelim();
    }
    if (message.reflectivityColor !== void 0) {
      Color32.encode(message.reflectivityColor, writer.uint32(74).fork()).ldelim();
    }
    if (message.transparencyMode !== void 0) {
      writer.uint32(80).int32(message.transparencyMode);
    }
    if (message.metallic !== void 0) {
      writer.uint32(93).float(message.metallic);
    }
    if (message.roughness !== void 0) {
      writer.uint32(101).float(message.roughness);
    }
    if (message.specularIntensity !== void 0) {
      writer.uint32(117).float(message.specularIntensity);
    }
    if (message.emissiveIntensity !== void 0) {
      writer.uint32(125).float(message.emissiveIntensity);
    }
    if (message.directIntensity !== void 0) {
      writer.uint32(133).float(message.directIntensity);
    }
    return writer;
  }
  PBMaterial_PbrMaterial2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal31.default.Reader ? input : import_minimal31.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBMaterial_PbrMaterial();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.texture = TextureUnion.decode(reader, reader.uint32());
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.alphaTest = reader.float();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.castShadows = reader.bool();
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.alphaTexture = TextureUnion.decode(reader, reader.uint32());
          continue;
        case 5:
          if (tag !== 42) {
            break;
          }
          message.emissiveTexture = TextureUnion.decode(reader, reader.uint32());
          continue;
        case 6:
          if (tag !== 50) {
            break;
          }
          message.bumpTexture = TextureUnion.decode(reader, reader.uint32());
          continue;
        case 7:
          if (tag !== 58) {
            break;
          }
          message.albedoColor = Color42.decode(reader, reader.uint32());
          continue;
        case 8:
          if (tag !== 66) {
            break;
          }
          message.emissiveColor = Color32.decode(reader, reader.uint32());
          continue;
        case 9:
          if (tag !== 74) {
            break;
          }
          message.reflectivityColor = Color32.decode(reader, reader.uint32());
          continue;
        case 10:
          if (tag !== 80) {
            break;
          }
          message.transparencyMode = reader.int32();
          continue;
        case 11:
          if (tag !== 93) {
            break;
          }
          message.metallic = reader.float();
          continue;
        case 12:
          if (tag !== 101) {
            break;
          }
          message.roughness = reader.float();
          continue;
        case 14:
          if (tag !== 117) {
            break;
          }
          message.specularIntensity = reader.float();
          continue;
        case 15:
          if (tag !== 125) {
            break;
          }
          message.emissiveIntensity = reader.float();
          continue;
        case 16:
          if (tag !== 133) {
            break;
          }
          message.directIntensity = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBMaterial_PbrMaterial2.decode = decode;
})(PBMaterial_PbrMaterial || (PBMaterial_PbrMaterial = {}));
function createBasePBMaterial_GltfMaterial() {
  return { gltfSrc: "", name: "" };
}
var PBMaterial_GltfMaterial;
(function(PBMaterial_GltfMaterial2) {
  function encode(message, writer = import_minimal31.default.Writer.create()) {
    if (message.gltfSrc !== "") {
      writer.uint32(10).string(message.gltfSrc);
    }
    if (message.name !== "") {
      writer.uint32(18).string(message.name);
    }
    return writer;
  }
  PBMaterial_GltfMaterial2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal31.default.Reader ? input : import_minimal31.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBMaterial_GltfMaterial();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.gltfSrc = reader.string();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.name = reader.string();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBMaterial_GltfMaterial2.decode = decode;
})(PBMaterial_GltfMaterial || (PBMaterial_GltfMaterial = {}));

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/gltf_node_modifiers.gen.js
function createBasePBGltfNodeModifiers() {
  return { modifiers: [] };
}
var PBGltfNodeModifiers;
(function(PBGltfNodeModifiers2) {
  function encode(message, writer = import_minimal32.default.Writer.create()) {
    for (const v of message.modifiers) {
      PBGltfNodeModifiers_GltfNodeModifier.encode(v, writer.uint32(10).fork()).ldelim();
    }
    return writer;
  }
  PBGltfNodeModifiers2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal32.default.Reader ? input : import_minimal32.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBGltfNodeModifiers();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.modifiers.push(PBGltfNodeModifiers_GltfNodeModifier.decode(reader, reader.uint32()));
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBGltfNodeModifiers2.decode = decode;
})(PBGltfNodeModifiers || (PBGltfNodeModifiers = {}));
function createBasePBGltfNodeModifiers_GltfNodeModifier() {
  return { path: "", castShadows: void 0, material: void 0 };
}
var PBGltfNodeModifiers_GltfNodeModifier;
(function(PBGltfNodeModifiers_GltfNodeModifier2) {
  function encode(message, writer = import_minimal32.default.Writer.create()) {
    if (message.path !== "") {
      writer.uint32(10).string(message.path);
    }
    if (message.castShadows !== void 0) {
      writer.uint32(16).bool(message.castShadows);
    }
    if (message.material !== void 0) {
      PBMaterial.encode(message.material, writer.uint32(26).fork()).ldelim();
    }
    return writer;
  }
  PBGltfNodeModifiers_GltfNodeModifier2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal32.default.Reader ? input : import_minimal32.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBGltfNodeModifiers_GltfNodeModifier();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.path = reader.string();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.castShadows = reader.bool();
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.material = PBMaterial.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBGltfNodeModifiers_GltfNodeModifier2.decode = decode;
})(PBGltfNodeModifiers_GltfNodeModifier || (PBGltfNodeModifiers_GltfNodeModifier = {}));

// node_modules/@dcl/ecs/dist/components/generated/GltfNodeModifiers.gen.js
var GltfNodeModifiersSchema = {
  COMPONENT_ID: 1099,
  serialize(value, builder) {
    const writer = PBGltfNodeModifiers.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBGltfNodeModifiers.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBGltfNodeModifiers.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBGltfNodeModifiers"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/input_modifier.gen.js
var import_minimal33 = __toESM(require_minimal2());
function createBasePBInputModifier() {
  return { mode: void 0 };
}
var PBInputModifier;
(function(PBInputModifier2) {
  function encode(message, writer = import_minimal33.default.Writer.create()) {
    switch (message.mode?.$case) {
      case "standard":
        PBInputModifier_StandardInput.encode(message.mode.standard, writer.uint32(10).fork()).ldelim();
        break;
    }
    return writer;
  }
  PBInputModifier2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal33.default.Reader ? input : import_minimal33.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBInputModifier();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.mode = { $case: "standard", standard: PBInputModifier_StandardInput.decode(reader, reader.uint32()) };
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBInputModifier2.decode = decode;
})(PBInputModifier || (PBInputModifier = {}));
function createBasePBInputModifier_StandardInput() {
  return {
    disableAll: void 0,
    disableWalk: void 0,
    disableJog: void 0,
    disableRun: void 0,
    disableJump: void 0,
    disableEmote: void 0,
    disableDoubleJump: void 0,
    disableGliding: void 0
  };
}
var PBInputModifier_StandardInput;
(function(PBInputModifier_StandardInput2) {
  function encode(message, writer = import_minimal33.default.Writer.create()) {
    if (message.disableAll !== void 0) {
      writer.uint32(8).bool(message.disableAll);
    }
    if (message.disableWalk !== void 0) {
      writer.uint32(16).bool(message.disableWalk);
    }
    if (message.disableJog !== void 0) {
      writer.uint32(24).bool(message.disableJog);
    }
    if (message.disableRun !== void 0) {
      writer.uint32(32).bool(message.disableRun);
    }
    if (message.disableJump !== void 0) {
      writer.uint32(40).bool(message.disableJump);
    }
    if (message.disableEmote !== void 0) {
      writer.uint32(48).bool(message.disableEmote);
    }
    if (message.disableDoubleJump !== void 0) {
      writer.uint32(56).bool(message.disableDoubleJump);
    }
    if (message.disableGliding !== void 0) {
      writer.uint32(64).bool(message.disableGliding);
    }
    return writer;
  }
  PBInputModifier_StandardInput2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal33.default.Reader ? input : import_minimal33.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBInputModifier_StandardInput();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.disableAll = reader.bool();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.disableWalk = reader.bool();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.disableJog = reader.bool();
          continue;
        case 4:
          if (tag !== 32) {
            break;
          }
          message.disableRun = reader.bool();
          continue;
        case 5:
          if (tag !== 40) {
            break;
          }
          message.disableJump = reader.bool();
          continue;
        case 6:
          if (tag !== 48) {
            break;
          }
          message.disableEmote = reader.bool();
          continue;
        case 7:
          if (tag !== 56) {
            break;
          }
          message.disableDoubleJump = reader.bool();
          continue;
        case 8:
          if (tag !== 64) {
            break;
          }
          message.disableGliding = reader.bool();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBInputModifier_StandardInput2.decode = decode;
})(PBInputModifier_StandardInput || (PBInputModifier_StandardInput = {}));

// node_modules/@dcl/ecs/dist/components/generated/InputModifier.gen.js
var InputModifierSchema = {
  COMPONENT_ID: 1078,
  serialize(value, builder) {
    const writer = PBInputModifier.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBInputModifier.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBInputModifier.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBInputModifier"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/light_source.gen.js
var import_minimal34 = __toESM(require_minimal2());
function createBasePBLightSource() {
  return {
    active: void 0,
    color: void 0,
    intensity: void 0,
    range: void 0,
    shadow: void 0,
    shadowMaskTexture: void 0,
    type: void 0
  };
}
var PBLightSource;
(function(PBLightSource2) {
  function encode(message, writer = import_minimal34.default.Writer.create()) {
    if (message.active !== void 0) {
      writer.uint32(8).bool(message.active);
    }
    if (message.color !== void 0) {
      Color32.encode(message.color, writer.uint32(18).fork()).ldelim();
    }
    if (message.intensity !== void 0) {
      writer.uint32(29).float(message.intensity);
    }
    if (message.range !== void 0) {
      writer.uint32(37).float(message.range);
    }
    if (message.shadow !== void 0) {
      writer.uint32(40).bool(message.shadow);
    }
    if (message.shadowMaskTexture !== void 0) {
      TextureUnion.encode(message.shadowMaskTexture, writer.uint32(50).fork()).ldelim();
    }
    switch (message.type?.$case) {
      case "point":
        PBLightSource_Point.encode(message.type.point, writer.uint32(58).fork()).ldelim();
        break;
      case "spot":
        PBLightSource_Spot.encode(message.type.spot, writer.uint32(66).fork()).ldelim();
        break;
    }
    return writer;
  }
  PBLightSource2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal34.default.Reader ? input : import_minimal34.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBLightSource();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.active = reader.bool();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.color = Color32.decode(reader, reader.uint32());
          continue;
        case 3:
          if (tag !== 29) {
            break;
          }
          message.intensity = reader.float();
          continue;
        case 4:
          if (tag !== 37) {
            break;
          }
          message.range = reader.float();
          continue;
        case 5:
          if (tag !== 40) {
            break;
          }
          message.shadow = reader.bool();
          continue;
        case 6:
          if (tag !== 50) {
            break;
          }
          message.shadowMaskTexture = TextureUnion.decode(reader, reader.uint32());
          continue;
        case 7:
          if (tag !== 58) {
            break;
          }
          message.type = { $case: "point", point: PBLightSource_Point.decode(reader, reader.uint32()) };
          continue;
        case 8:
          if (tag !== 66) {
            break;
          }
          message.type = { $case: "spot", spot: PBLightSource_Spot.decode(reader, reader.uint32()) };
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBLightSource2.decode = decode;
})(PBLightSource || (PBLightSource = {}));
function createBasePBLightSource_Point() {
  return {};
}
var PBLightSource_Point;
(function(PBLightSource_Point2) {
  function encode(_, writer = import_minimal34.default.Writer.create()) {
    return writer;
  }
  PBLightSource_Point2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal34.default.Reader ? input : import_minimal34.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBLightSource_Point();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBLightSource_Point2.decode = decode;
})(PBLightSource_Point || (PBLightSource_Point = {}));
function createBasePBLightSource_Spot() {
  return { innerAngle: void 0, outerAngle: void 0 };
}
var PBLightSource_Spot;
(function(PBLightSource_Spot2) {
  function encode(message, writer = import_minimal34.default.Writer.create()) {
    if (message.innerAngle !== void 0) {
      writer.uint32(77).float(message.innerAngle);
    }
    if (message.outerAngle !== void 0) {
      writer.uint32(85).float(message.outerAngle);
    }
    return writer;
  }
  PBLightSource_Spot2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal34.default.Reader ? input : import_minimal34.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBLightSource_Spot();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 9:
          if (tag !== 77) {
            break;
          }
          message.innerAngle = reader.float();
          continue;
        case 10:
          if (tag !== 85) {
            break;
          }
          message.outerAngle = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBLightSource_Spot2.decode = decode;
})(PBLightSource_Spot || (PBLightSource_Spot = {}));

// node_modules/@dcl/ecs/dist/components/generated/LightSource.gen.js
var LightSourceSchema = {
  COMPONENT_ID: 1079,
  serialize(value, builder) {
    const writer = PBLightSource.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBLightSource.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBLightSource.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBLightSource"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/main_camera.gen.js
var import_minimal35 = __toESM(require_minimal2());
function createBasePBMainCamera() {
  return { virtualCameraEntity: void 0 };
}
var PBMainCamera;
(function(PBMainCamera2) {
  function encode(message, writer = import_minimal35.default.Writer.create()) {
    if (message.virtualCameraEntity !== void 0) {
      writer.uint32(8).uint32(message.virtualCameraEntity);
    }
    return writer;
  }
  PBMainCamera2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal35.default.Reader ? input : import_minimal35.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBMainCamera();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.virtualCameraEntity = reader.uint32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBMainCamera2.decode = decode;
})(PBMainCamera || (PBMainCamera = {}));

// node_modules/@dcl/ecs/dist/components/generated/MainCamera.gen.js
var MainCameraSchema = {
  COMPONENT_ID: 1075,
  serialize(value, builder) {
    const writer = PBMainCamera.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBMainCamera.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBMainCamera.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBMainCamera"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/Material.gen.js
var MaterialSchema = {
  COMPONENT_ID: 1017,
  serialize(value, builder) {
    const writer = PBMaterial.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBMaterial.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBMaterial.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBMaterial"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/mesh_collider.gen.js
var import_minimal36 = __toESM(require_minimal2());
var ColliderLayer2;
(function(ColliderLayer3) {
  ColliderLayer3[ColliderLayer3["CL_NONE"] = 0] = "CL_NONE";
  ColliderLayer3[ColliderLayer3["CL_POINTER"] = 1] = "CL_POINTER";
  ColliderLayer3[ColliderLayer3["CL_PHYSICS"] = 2] = "CL_PHYSICS";
  ColliderLayer3[ColliderLayer3["CL_PLAYER"] = 4] = "CL_PLAYER";
  ColliderLayer3[ColliderLayer3["CL_MAIN_PLAYER"] = 8] = "CL_MAIN_PLAYER";
  ColliderLayer3[ColliderLayer3["CL_RESERVED3"] = 16] = "CL_RESERVED3";
  ColliderLayer3[ColliderLayer3["CL_RESERVED4"] = 32] = "CL_RESERVED4";
  ColliderLayer3[ColliderLayer3["CL_RESERVED5"] = 64] = "CL_RESERVED5";
  ColliderLayer3[ColliderLayer3["CL_RESERVED6"] = 128] = "CL_RESERVED6";
  ColliderLayer3[ColliderLayer3["CL_CUSTOM1"] = 256] = "CL_CUSTOM1";
  ColliderLayer3[ColliderLayer3["CL_CUSTOM2"] = 512] = "CL_CUSTOM2";
  ColliderLayer3[ColliderLayer3["CL_CUSTOM3"] = 1024] = "CL_CUSTOM3";
  ColliderLayer3[ColliderLayer3["CL_CUSTOM4"] = 2048] = "CL_CUSTOM4";
  ColliderLayer3[ColliderLayer3["CL_CUSTOM5"] = 4096] = "CL_CUSTOM5";
  ColliderLayer3[ColliderLayer3["CL_CUSTOM6"] = 8192] = "CL_CUSTOM6";
  ColliderLayer3[ColliderLayer3["CL_CUSTOM7"] = 16384] = "CL_CUSTOM7";
  ColliderLayer3[ColliderLayer3["CL_CUSTOM8"] = 32768] = "CL_CUSTOM8";
})(ColliderLayer2 || (ColliderLayer2 = {}));
function createBasePBMeshCollider() {
  return { collisionMask: void 0, mesh: void 0 };
}
var PBMeshCollider;
(function(PBMeshCollider2) {
  function encode(message, writer = import_minimal36.default.Writer.create()) {
    if (message.collisionMask !== void 0) {
      writer.uint32(8).uint32(message.collisionMask);
    }
    switch (message.mesh?.$case) {
      case "box":
        PBMeshCollider_BoxMesh.encode(message.mesh.box, writer.uint32(18).fork()).ldelim();
        break;
      case "sphere":
        PBMeshCollider_SphereMesh.encode(message.mesh.sphere, writer.uint32(26).fork()).ldelim();
        break;
      case "cylinder":
        PBMeshCollider_CylinderMesh.encode(message.mesh.cylinder, writer.uint32(34).fork()).ldelim();
        break;
      case "plane":
        PBMeshCollider_PlaneMesh.encode(message.mesh.plane, writer.uint32(42).fork()).ldelim();
        break;
      case "gltf":
        PBMeshCollider_GltfMesh.encode(message.mesh.gltf, writer.uint32(50).fork()).ldelim();
        break;
    }
    return writer;
  }
  PBMeshCollider2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal36.default.Reader ? input : import_minimal36.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBMeshCollider();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.collisionMask = reader.uint32();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.mesh = { $case: "box", box: PBMeshCollider_BoxMesh.decode(reader, reader.uint32()) };
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.mesh = { $case: "sphere", sphere: PBMeshCollider_SphereMesh.decode(reader, reader.uint32()) };
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.mesh = { $case: "cylinder", cylinder: PBMeshCollider_CylinderMesh.decode(reader, reader.uint32()) };
          continue;
        case 5:
          if (tag !== 42) {
            break;
          }
          message.mesh = { $case: "plane", plane: PBMeshCollider_PlaneMesh.decode(reader, reader.uint32()) };
          continue;
        case 6:
          if (tag !== 50) {
            break;
          }
          message.mesh = { $case: "gltf", gltf: PBMeshCollider_GltfMesh.decode(reader, reader.uint32()) };
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBMeshCollider2.decode = decode;
})(PBMeshCollider || (PBMeshCollider = {}));
function createBasePBMeshCollider_BoxMesh() {
  return {};
}
var PBMeshCollider_BoxMesh;
(function(PBMeshCollider_BoxMesh2) {
  function encode(_, writer = import_minimal36.default.Writer.create()) {
    return writer;
  }
  PBMeshCollider_BoxMesh2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal36.default.Reader ? input : import_minimal36.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBMeshCollider_BoxMesh();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBMeshCollider_BoxMesh2.decode = decode;
})(PBMeshCollider_BoxMesh || (PBMeshCollider_BoxMesh = {}));
function createBasePBMeshCollider_CylinderMesh() {
  return { radiusTop: void 0, radiusBottom: void 0 };
}
var PBMeshCollider_CylinderMesh;
(function(PBMeshCollider_CylinderMesh2) {
  function encode(message, writer = import_minimal36.default.Writer.create()) {
    if (message.radiusTop !== void 0) {
      writer.uint32(13).float(message.radiusTop);
    }
    if (message.radiusBottom !== void 0) {
      writer.uint32(21).float(message.radiusBottom);
    }
    return writer;
  }
  PBMeshCollider_CylinderMesh2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal36.default.Reader ? input : import_minimal36.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBMeshCollider_CylinderMesh();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.radiusTop = reader.float();
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.radiusBottom = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBMeshCollider_CylinderMesh2.decode = decode;
})(PBMeshCollider_CylinderMesh || (PBMeshCollider_CylinderMesh = {}));
function createBasePBMeshCollider_PlaneMesh() {
  return {};
}
var PBMeshCollider_PlaneMesh;
(function(PBMeshCollider_PlaneMesh2) {
  function encode(_, writer = import_minimal36.default.Writer.create()) {
    return writer;
  }
  PBMeshCollider_PlaneMesh2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal36.default.Reader ? input : import_minimal36.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBMeshCollider_PlaneMesh();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBMeshCollider_PlaneMesh2.decode = decode;
})(PBMeshCollider_PlaneMesh || (PBMeshCollider_PlaneMesh = {}));
function createBasePBMeshCollider_SphereMesh() {
  return {};
}
var PBMeshCollider_SphereMesh;
(function(PBMeshCollider_SphereMesh2) {
  function encode(_, writer = import_minimal36.default.Writer.create()) {
    return writer;
  }
  PBMeshCollider_SphereMesh2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal36.default.Reader ? input : import_minimal36.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBMeshCollider_SphereMesh();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBMeshCollider_SphereMesh2.decode = decode;
})(PBMeshCollider_SphereMesh || (PBMeshCollider_SphereMesh = {}));
function createBasePBMeshCollider_GltfMesh() {
  return { gltfSrc: "", name: "" };
}
var PBMeshCollider_GltfMesh;
(function(PBMeshCollider_GltfMesh2) {
  function encode(message, writer = import_minimal36.default.Writer.create()) {
    if (message.gltfSrc !== "") {
      writer.uint32(10).string(message.gltfSrc);
    }
    if (message.name !== "") {
      writer.uint32(18).string(message.name);
    }
    return writer;
  }
  PBMeshCollider_GltfMesh2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal36.default.Reader ? input : import_minimal36.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBMeshCollider_GltfMesh();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.gltfSrc = reader.string();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.name = reader.string();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBMeshCollider_GltfMesh2.decode = decode;
})(PBMeshCollider_GltfMesh || (PBMeshCollider_GltfMesh = {}));

// node_modules/@dcl/ecs/dist/components/generated/MeshCollider.gen.js
var MeshColliderSchema = {
  COMPONENT_ID: 1019,
  serialize(value, builder) {
    const writer = PBMeshCollider.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBMeshCollider.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBMeshCollider.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBMeshCollider"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/mesh_renderer.gen.js
var import_minimal37 = __toESM(require_minimal2());
function createBasePBMeshRenderer() {
  return { mesh: void 0 };
}
var PBMeshRenderer;
(function(PBMeshRenderer2) {
  function encode(message, writer = import_minimal37.default.Writer.create()) {
    switch (message.mesh?.$case) {
      case "box":
        PBMeshRenderer_BoxMesh.encode(message.mesh.box, writer.uint32(10).fork()).ldelim();
        break;
      case "sphere":
        PBMeshRenderer_SphereMesh.encode(message.mesh.sphere, writer.uint32(18).fork()).ldelim();
        break;
      case "cylinder":
        PBMeshRenderer_CylinderMesh.encode(message.mesh.cylinder, writer.uint32(26).fork()).ldelim();
        break;
      case "plane":
        PBMeshRenderer_PlaneMesh.encode(message.mesh.plane, writer.uint32(34).fork()).ldelim();
        break;
      case "gltf":
        PBMeshRenderer_GltfMesh.encode(message.mesh.gltf, writer.uint32(42).fork()).ldelim();
        break;
    }
    return writer;
  }
  PBMeshRenderer2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal37.default.Reader ? input : import_minimal37.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBMeshRenderer();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.mesh = { $case: "box", box: PBMeshRenderer_BoxMesh.decode(reader, reader.uint32()) };
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.mesh = { $case: "sphere", sphere: PBMeshRenderer_SphereMesh.decode(reader, reader.uint32()) };
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.mesh = { $case: "cylinder", cylinder: PBMeshRenderer_CylinderMesh.decode(reader, reader.uint32()) };
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.mesh = { $case: "plane", plane: PBMeshRenderer_PlaneMesh.decode(reader, reader.uint32()) };
          continue;
        case 5:
          if (tag !== 42) {
            break;
          }
          message.mesh = { $case: "gltf", gltf: PBMeshRenderer_GltfMesh.decode(reader, reader.uint32()) };
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBMeshRenderer2.decode = decode;
})(PBMeshRenderer || (PBMeshRenderer = {}));
function createBasePBMeshRenderer_BoxMesh() {
  return { uvs: [] };
}
var PBMeshRenderer_BoxMesh;
(function(PBMeshRenderer_BoxMesh2) {
  function encode(message, writer = import_minimal37.default.Writer.create()) {
    writer.uint32(10).fork();
    for (const v of message.uvs) {
      writer.float(v);
    }
    writer.ldelim();
    return writer;
  }
  PBMeshRenderer_BoxMesh2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal37.default.Reader ? input : import_minimal37.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBMeshRenderer_BoxMesh();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag === 13) {
            message.uvs.push(reader.float());
            continue;
          }
          if (tag === 10) {
            const end2 = reader.uint32() + reader.pos;
            while (reader.pos < end2) {
              message.uvs.push(reader.float());
            }
            continue;
          }
          break;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBMeshRenderer_BoxMesh2.decode = decode;
})(PBMeshRenderer_BoxMesh || (PBMeshRenderer_BoxMesh = {}));
function createBasePBMeshRenderer_CylinderMesh() {
  return { radiusTop: void 0, radiusBottom: void 0 };
}
var PBMeshRenderer_CylinderMesh;
(function(PBMeshRenderer_CylinderMesh2) {
  function encode(message, writer = import_minimal37.default.Writer.create()) {
    if (message.radiusTop !== void 0) {
      writer.uint32(13).float(message.radiusTop);
    }
    if (message.radiusBottom !== void 0) {
      writer.uint32(21).float(message.radiusBottom);
    }
    return writer;
  }
  PBMeshRenderer_CylinderMesh2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal37.default.Reader ? input : import_minimal37.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBMeshRenderer_CylinderMesh();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.radiusTop = reader.float();
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.radiusBottom = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBMeshRenderer_CylinderMesh2.decode = decode;
})(PBMeshRenderer_CylinderMesh || (PBMeshRenderer_CylinderMesh = {}));
function createBasePBMeshRenderer_PlaneMesh() {
  return { uvs: [] };
}
var PBMeshRenderer_PlaneMesh;
(function(PBMeshRenderer_PlaneMesh2) {
  function encode(message, writer = import_minimal37.default.Writer.create()) {
    writer.uint32(10).fork();
    for (const v of message.uvs) {
      writer.float(v);
    }
    writer.ldelim();
    return writer;
  }
  PBMeshRenderer_PlaneMesh2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal37.default.Reader ? input : import_minimal37.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBMeshRenderer_PlaneMesh();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag === 13) {
            message.uvs.push(reader.float());
            continue;
          }
          if (tag === 10) {
            const end2 = reader.uint32() + reader.pos;
            while (reader.pos < end2) {
              message.uvs.push(reader.float());
            }
            continue;
          }
          break;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBMeshRenderer_PlaneMesh2.decode = decode;
})(PBMeshRenderer_PlaneMesh || (PBMeshRenderer_PlaneMesh = {}));
function createBasePBMeshRenderer_SphereMesh() {
  return {};
}
var PBMeshRenderer_SphereMesh;
(function(PBMeshRenderer_SphereMesh2) {
  function encode(_, writer = import_minimal37.default.Writer.create()) {
    return writer;
  }
  PBMeshRenderer_SphereMesh2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal37.default.Reader ? input : import_minimal37.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBMeshRenderer_SphereMesh();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBMeshRenderer_SphereMesh2.decode = decode;
})(PBMeshRenderer_SphereMesh || (PBMeshRenderer_SphereMesh = {}));
function createBasePBMeshRenderer_GltfMesh() {
  return { gltfSrc: "", name: "" };
}
var PBMeshRenderer_GltfMesh;
(function(PBMeshRenderer_GltfMesh2) {
  function encode(message, writer = import_minimal37.default.Writer.create()) {
    if (message.gltfSrc !== "") {
      writer.uint32(10).string(message.gltfSrc);
    }
    if (message.name !== "") {
      writer.uint32(18).string(message.name);
    }
    return writer;
  }
  PBMeshRenderer_GltfMesh2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal37.default.Reader ? input : import_minimal37.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBMeshRenderer_GltfMesh();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.gltfSrc = reader.string();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.name = reader.string();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBMeshRenderer_GltfMesh2.decode = decode;
})(PBMeshRenderer_GltfMesh || (PBMeshRenderer_GltfMesh = {}));

// node_modules/@dcl/ecs/dist/components/generated/MeshRenderer.gen.js
var MeshRendererSchema = {
  COMPONENT_ID: 1018,
  serialize(value, builder) {
    const writer = PBMeshRenderer.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBMeshRenderer.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBMeshRenderer.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBMeshRenderer"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/nft_shape.gen.js
var import_minimal38 = __toESM(require_minimal2());
var NftFrameType;
(function(NftFrameType2) {
  NftFrameType2[NftFrameType2["NFT_CLASSIC"] = 0] = "NFT_CLASSIC";
  NftFrameType2[NftFrameType2["NFT_BAROQUE_ORNAMENT"] = 1] = "NFT_BAROQUE_ORNAMENT";
  NftFrameType2[NftFrameType2["NFT_DIAMOND_ORNAMENT"] = 2] = "NFT_DIAMOND_ORNAMENT";
  NftFrameType2[NftFrameType2["NFT_MINIMAL_WIDE"] = 3] = "NFT_MINIMAL_WIDE";
  NftFrameType2[NftFrameType2["NFT_MINIMAL_GREY"] = 4] = "NFT_MINIMAL_GREY";
  NftFrameType2[NftFrameType2["NFT_BLOCKY"] = 5] = "NFT_BLOCKY";
  NftFrameType2[NftFrameType2["NFT_GOLD_EDGES"] = 6] = "NFT_GOLD_EDGES";
  NftFrameType2[NftFrameType2["NFT_GOLD_CARVED"] = 7] = "NFT_GOLD_CARVED";
  NftFrameType2[NftFrameType2["NFT_GOLD_WIDE"] = 8] = "NFT_GOLD_WIDE";
  NftFrameType2[NftFrameType2["NFT_GOLD_ROUNDED"] = 9] = "NFT_GOLD_ROUNDED";
  NftFrameType2[NftFrameType2["NFT_METAL_MEDIUM"] = 10] = "NFT_METAL_MEDIUM";
  NftFrameType2[NftFrameType2["NFT_METAL_WIDE"] = 11] = "NFT_METAL_WIDE";
  NftFrameType2[NftFrameType2["NFT_METAL_SLIM"] = 12] = "NFT_METAL_SLIM";
  NftFrameType2[NftFrameType2["NFT_METAL_ROUNDED"] = 13] = "NFT_METAL_ROUNDED";
  NftFrameType2[NftFrameType2["NFT_PINS"] = 14] = "NFT_PINS";
  NftFrameType2[NftFrameType2["NFT_MINIMAL_BLACK"] = 15] = "NFT_MINIMAL_BLACK";
  NftFrameType2[NftFrameType2["NFT_MINIMAL_WHITE"] = 16] = "NFT_MINIMAL_WHITE";
  NftFrameType2[NftFrameType2["NFT_TAPE"] = 17] = "NFT_TAPE";
  NftFrameType2[NftFrameType2["NFT_WOOD_SLIM"] = 18] = "NFT_WOOD_SLIM";
  NftFrameType2[NftFrameType2["NFT_WOOD_WIDE"] = 19] = "NFT_WOOD_WIDE";
  NftFrameType2[NftFrameType2["NFT_WOOD_TWIGS"] = 20] = "NFT_WOOD_TWIGS";
  NftFrameType2[NftFrameType2["NFT_CANVAS"] = 21] = "NFT_CANVAS";
  NftFrameType2[NftFrameType2["NFT_NONE"] = 22] = "NFT_NONE";
})(NftFrameType || (NftFrameType = {}));
function createBasePBNftShape() {
  return { urn: "", style: void 0, color: void 0 };
}
var PBNftShape;
(function(PBNftShape2) {
  function encode(message, writer = import_minimal38.default.Writer.create()) {
    if (message.urn !== "") {
      writer.uint32(10).string(message.urn);
    }
    if (message.style !== void 0) {
      writer.uint32(16).int32(message.style);
    }
    if (message.color !== void 0) {
      Color32.encode(message.color, writer.uint32(26).fork()).ldelim();
    }
    return writer;
  }
  PBNftShape2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal38.default.Reader ? input : import_minimal38.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBNftShape();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.urn = reader.string();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.style = reader.int32();
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.color = Color32.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBNftShape2.decode = decode;
})(PBNftShape || (PBNftShape = {}));

// node_modules/@dcl/ecs/dist/components/generated/NftShape.gen.js
var NftShapeSchema = {
  COMPONENT_ID: 1040,
  serialize(value, builder) {
    const writer = PBNftShape.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBNftShape.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBNftShape.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBNftShape"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/particle_system.gen.js
var import_minimal40 = __toESM(require_minimal2());

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/common/floats.gen.js
var import_minimal39 = __toESM(require_minimal2());
function createBaseFloatRange() {
  return { start: 0, end: 0 };
}
var FloatRange;
(function(FloatRange2) {
  function encode(message, writer = import_minimal39.default.Writer.create()) {
    if (message.start !== 0) {
      writer.uint32(13).float(message.start);
    }
    if (message.end !== 0) {
      writer.uint32(21).float(message.end);
    }
    return writer;
  }
  FloatRange2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal39.default.Reader ? input : import_minimal39.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseFloatRange();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.start = reader.float();
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.end = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  FloatRange2.decode = decode;
})(FloatRange || (FloatRange = {}));

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/particle_system.gen.js
var PBParticleSystem_BlendMode;
(function(PBParticleSystem_BlendMode2) {
  PBParticleSystem_BlendMode2[PBParticleSystem_BlendMode2["PSB_ALPHA"] = 0] = "PSB_ALPHA";
  PBParticleSystem_BlendMode2[PBParticleSystem_BlendMode2["PSB_ADD"] = 1] = "PSB_ADD";
  PBParticleSystem_BlendMode2[PBParticleSystem_BlendMode2["PSB_MULTIPLY"] = 2] = "PSB_MULTIPLY";
})(PBParticleSystem_BlendMode || (PBParticleSystem_BlendMode = {}));
var PBParticleSystem_PlaybackState;
(function(PBParticleSystem_PlaybackState2) {
  PBParticleSystem_PlaybackState2[PBParticleSystem_PlaybackState2["PS_PLAYING"] = 0] = "PS_PLAYING";
  PBParticleSystem_PlaybackState2[PBParticleSystem_PlaybackState2["PS_PAUSED"] = 1] = "PS_PAUSED";
  PBParticleSystem_PlaybackState2[PBParticleSystem_PlaybackState2["PS_STOPPED"] = 2] = "PS_STOPPED";
})(PBParticleSystem_PlaybackState || (PBParticleSystem_PlaybackState = {}));
var PBParticleSystem_SimulationSpace;
(function(PBParticleSystem_SimulationSpace2) {
  PBParticleSystem_SimulationSpace2[PBParticleSystem_SimulationSpace2["PSS_LOCAL"] = 0] = "PSS_LOCAL";
  PBParticleSystem_SimulationSpace2[PBParticleSystem_SimulationSpace2["PSS_WORLD"] = 1] = "PSS_WORLD";
})(PBParticleSystem_SimulationSpace || (PBParticleSystem_SimulationSpace = {}));
function createBasePBParticleSystem() {
  return {
    active: void 0,
    rate: void 0,
    maxParticles: void 0,
    lifetime: void 0,
    gravity: void 0,
    additionalForce: void 0,
    initialSize: void 0,
    sizeOverTime: void 0,
    initialRotation: void 0,
    rotationOverTime: void 0,
    faceTravelDirection: void 0,
    initialColor: void 0,
    colorOverTime: void 0,
    initialVelocitySpeed: void 0,
    texture: void 0,
    blendMode: void 0,
    billboard: void 0,
    spriteSheet: void 0,
    shape: void 0,
    loop: void 0,
    prewarm: void 0,
    simulationSpace: void 0,
    limitVelocity: void 0,
    playbackState: void 0,
    bursts: void 0
  };
}
var PBParticleSystem;
(function(PBParticleSystem2) {
  function encode(message, writer = import_minimal40.default.Writer.create()) {
    if (message.active !== void 0) {
      writer.uint32(8).bool(message.active);
    }
    if (message.rate !== void 0) {
      writer.uint32(21).float(message.rate);
    }
    if (message.maxParticles !== void 0) {
      writer.uint32(24).uint32(message.maxParticles);
    }
    if (message.lifetime !== void 0) {
      writer.uint32(37).float(message.lifetime);
    }
    if (message.gravity !== void 0) {
      writer.uint32(45).float(message.gravity);
    }
    if (message.additionalForce !== void 0) {
      Vector32.encode(message.additionalForce, writer.uint32(50).fork()).ldelim();
    }
    if (message.initialSize !== void 0) {
      FloatRange.encode(message.initialSize, writer.uint32(58).fork()).ldelim();
    }
    if (message.sizeOverTime !== void 0) {
      FloatRange.encode(message.sizeOverTime, writer.uint32(66).fork()).ldelim();
    }
    if (message.initialRotation !== void 0) {
      Quaternion2.encode(message.initialRotation, writer.uint32(74).fork()).ldelim();
    }
    if (message.rotationOverTime !== void 0) {
      Quaternion2.encode(message.rotationOverTime, writer.uint32(82).fork()).ldelim();
    }
    if (message.faceTravelDirection !== void 0) {
      writer.uint32(224).bool(message.faceTravelDirection);
    }
    if (message.initialColor !== void 0) {
      ColorRange.encode(message.initialColor, writer.uint32(90).fork()).ldelim();
    }
    if (message.colorOverTime !== void 0) {
      ColorRange.encode(message.colorOverTime, writer.uint32(98).fork()).ldelim();
    }
    if (message.initialVelocitySpeed !== void 0) {
      FloatRange.encode(message.initialVelocitySpeed, writer.uint32(106).fork()).ldelim();
    }
    if (message.texture !== void 0) {
      Texture.encode(message.texture, writer.uint32(114).fork()).ldelim();
    }
    if (message.blendMode !== void 0) {
      writer.uint32(120).int32(message.blendMode);
    }
    if (message.billboard !== void 0) {
      writer.uint32(128).bool(message.billboard);
    }
    if (message.spriteSheet !== void 0) {
      PBParticleSystem_SpriteSheetAnimation.encode(message.spriteSheet, writer.uint32(138).fork()).ldelim();
    }
    switch (message.shape?.$case) {
      case "point":
        PBParticleSystem_Point.encode(message.shape.point, writer.uint32(146).fork()).ldelim();
        break;
      case "sphere":
        PBParticleSystem_Sphere.encode(message.shape.sphere, writer.uint32(154).fork()).ldelim();
        break;
      case "cone":
        PBParticleSystem_Cone.encode(message.shape.cone, writer.uint32(162).fork()).ldelim();
        break;
      case "box":
        PBParticleSystem_Box.encode(message.shape.box, writer.uint32(170).fork()).ldelim();
        break;
    }
    if (message.loop !== void 0) {
      writer.uint32(192).bool(message.loop);
    }
    if (message.prewarm !== void 0) {
      writer.uint32(200).bool(message.prewarm);
    }
    if (message.simulationSpace !== void 0) {
      writer.uint32(216).int32(message.simulationSpace);
    }
    if (message.limitVelocity !== void 0) {
      PBParticleSystem_LimitVelocity.encode(message.limitVelocity, writer.uint32(210).fork()).ldelim();
    }
    if (message.playbackState !== void 0) {
      writer.uint32(176).int32(message.playbackState);
    }
    if (message.bursts !== void 0) {
      PBParticleSystem_BurstConfiguration.encode(message.bursts, writer.uint32(234).fork()).ldelim();
    }
    return writer;
  }
  PBParticleSystem2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal40.default.Reader ? input : import_minimal40.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBParticleSystem();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.active = reader.bool();
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.rate = reader.float();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.maxParticles = reader.uint32();
          continue;
        case 4:
          if (tag !== 37) {
            break;
          }
          message.lifetime = reader.float();
          continue;
        case 5:
          if (tag !== 45) {
            break;
          }
          message.gravity = reader.float();
          continue;
        case 6:
          if (tag !== 50) {
            break;
          }
          message.additionalForce = Vector32.decode(reader, reader.uint32());
          continue;
        case 7:
          if (tag !== 58) {
            break;
          }
          message.initialSize = FloatRange.decode(reader, reader.uint32());
          continue;
        case 8:
          if (tag !== 66) {
            break;
          }
          message.sizeOverTime = FloatRange.decode(reader, reader.uint32());
          continue;
        case 9:
          if (tag !== 74) {
            break;
          }
          message.initialRotation = Quaternion2.decode(reader, reader.uint32());
          continue;
        case 10:
          if (tag !== 82) {
            break;
          }
          message.rotationOverTime = Quaternion2.decode(reader, reader.uint32());
          continue;
        case 28:
          if (tag !== 224) {
            break;
          }
          message.faceTravelDirection = reader.bool();
          continue;
        case 11:
          if (tag !== 90) {
            break;
          }
          message.initialColor = ColorRange.decode(reader, reader.uint32());
          continue;
        case 12:
          if (tag !== 98) {
            break;
          }
          message.colorOverTime = ColorRange.decode(reader, reader.uint32());
          continue;
        case 13:
          if (tag !== 106) {
            break;
          }
          message.initialVelocitySpeed = FloatRange.decode(reader, reader.uint32());
          continue;
        case 14:
          if (tag !== 114) {
            break;
          }
          message.texture = Texture.decode(reader, reader.uint32());
          continue;
        case 15:
          if (tag !== 120) {
            break;
          }
          message.blendMode = reader.int32();
          continue;
        case 16:
          if (tag !== 128) {
            break;
          }
          message.billboard = reader.bool();
          continue;
        case 17:
          if (tag !== 138) {
            break;
          }
          message.spriteSheet = PBParticleSystem_SpriteSheetAnimation.decode(reader, reader.uint32());
          continue;
        case 18:
          if (tag !== 146) {
            break;
          }
          message.shape = { $case: "point", point: PBParticleSystem_Point.decode(reader, reader.uint32()) };
          continue;
        case 19:
          if (tag !== 154) {
            break;
          }
          message.shape = { $case: "sphere", sphere: PBParticleSystem_Sphere.decode(reader, reader.uint32()) };
          continue;
        case 20:
          if (tag !== 162) {
            break;
          }
          message.shape = { $case: "cone", cone: PBParticleSystem_Cone.decode(reader, reader.uint32()) };
          continue;
        case 21:
          if (tag !== 170) {
            break;
          }
          message.shape = { $case: "box", box: PBParticleSystem_Box.decode(reader, reader.uint32()) };
          continue;
        case 24:
          if (tag !== 192) {
            break;
          }
          message.loop = reader.bool();
          continue;
        case 25:
          if (tag !== 200) {
            break;
          }
          message.prewarm = reader.bool();
          continue;
        case 27:
          if (tag !== 216) {
            break;
          }
          message.simulationSpace = reader.int32();
          continue;
        case 26:
          if (tag !== 210) {
            break;
          }
          message.limitVelocity = PBParticleSystem_LimitVelocity.decode(reader, reader.uint32());
          continue;
        case 22:
          if (tag !== 176) {
            break;
          }
          message.playbackState = reader.int32();
          continue;
        case 29:
          if (tag !== 234) {
            break;
          }
          message.bursts = PBParticleSystem_BurstConfiguration.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBParticleSystem2.decode = decode;
})(PBParticleSystem || (PBParticleSystem = {}));
function createBasePBParticleSystem_SpriteSheetAnimation() {
  return { tilesX: 0, tilesY: 0, framesPerSecond: void 0 };
}
var PBParticleSystem_SpriteSheetAnimation;
(function(PBParticleSystem_SpriteSheetAnimation2) {
  function encode(message, writer = import_minimal40.default.Writer.create()) {
    if (message.tilesX !== 0) {
      writer.uint32(8).uint32(message.tilesX);
    }
    if (message.tilesY !== 0) {
      writer.uint32(16).uint32(message.tilesY);
    }
    if (message.framesPerSecond !== void 0) {
      writer.uint32(29).float(message.framesPerSecond);
    }
    return writer;
  }
  PBParticleSystem_SpriteSheetAnimation2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal40.default.Reader ? input : import_minimal40.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBParticleSystem_SpriteSheetAnimation();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.tilesX = reader.uint32();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.tilesY = reader.uint32();
          continue;
        case 3:
          if (tag !== 29) {
            break;
          }
          message.framesPerSecond = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBParticleSystem_SpriteSheetAnimation2.decode = decode;
})(PBParticleSystem_SpriteSheetAnimation || (PBParticleSystem_SpriteSheetAnimation = {}));
function createBasePBParticleSystem_LimitVelocity() {
  return { speed: 0, dampen: void 0 };
}
var PBParticleSystem_LimitVelocity;
(function(PBParticleSystem_LimitVelocity2) {
  function encode(message, writer = import_minimal40.default.Writer.create()) {
    if (message.speed !== 0) {
      writer.uint32(13).float(message.speed);
    }
    if (message.dampen !== void 0) {
      writer.uint32(21).float(message.dampen);
    }
    return writer;
  }
  PBParticleSystem_LimitVelocity2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal40.default.Reader ? input : import_minimal40.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBParticleSystem_LimitVelocity();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.speed = reader.float();
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.dampen = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBParticleSystem_LimitVelocity2.decode = decode;
})(PBParticleSystem_LimitVelocity || (PBParticleSystem_LimitVelocity = {}));
function createBasePBParticleSystem_Point() {
  return {};
}
var PBParticleSystem_Point;
(function(PBParticleSystem_Point2) {
  function encode(_, writer = import_minimal40.default.Writer.create()) {
    return writer;
  }
  PBParticleSystem_Point2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal40.default.Reader ? input : import_minimal40.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBParticleSystem_Point();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBParticleSystem_Point2.decode = decode;
})(PBParticleSystem_Point || (PBParticleSystem_Point = {}));
function createBasePBParticleSystem_Sphere() {
  return { radius: void 0 };
}
var PBParticleSystem_Sphere;
(function(PBParticleSystem_Sphere2) {
  function encode(message, writer = import_minimal40.default.Writer.create()) {
    if (message.radius !== void 0) {
      writer.uint32(13).float(message.radius);
    }
    return writer;
  }
  PBParticleSystem_Sphere2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal40.default.Reader ? input : import_minimal40.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBParticleSystem_Sphere();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.radius = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBParticleSystem_Sphere2.decode = decode;
})(PBParticleSystem_Sphere || (PBParticleSystem_Sphere = {}));
function createBasePBParticleSystem_Cone() {
  return { angle: void 0, radius: void 0 };
}
var PBParticleSystem_Cone;
(function(PBParticleSystem_Cone2) {
  function encode(message, writer = import_minimal40.default.Writer.create()) {
    if (message.angle !== void 0) {
      writer.uint32(13).float(message.angle);
    }
    if (message.radius !== void 0) {
      writer.uint32(21).float(message.radius);
    }
    return writer;
  }
  PBParticleSystem_Cone2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal40.default.Reader ? input : import_minimal40.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBParticleSystem_Cone();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.angle = reader.float();
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.radius = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBParticleSystem_Cone2.decode = decode;
})(PBParticleSystem_Cone || (PBParticleSystem_Cone = {}));
function createBasePBParticleSystem_Box() {
  return { size: void 0 };
}
var PBParticleSystem_Box;
(function(PBParticleSystem_Box2) {
  function encode(message, writer = import_minimal40.default.Writer.create()) {
    if (message.size !== void 0) {
      Vector32.encode(message.size, writer.uint32(10).fork()).ldelim();
    }
    return writer;
  }
  PBParticleSystem_Box2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal40.default.Reader ? input : import_minimal40.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBParticleSystem_Box();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.size = Vector32.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBParticleSystem_Box2.decode = decode;
})(PBParticleSystem_Box || (PBParticleSystem_Box = {}));
function createBasePBParticleSystem_BurstConfiguration() {
  return { values: [] };
}
var PBParticleSystem_BurstConfiguration;
(function(PBParticleSystem_BurstConfiguration2) {
  function encode(message, writer = import_minimal40.default.Writer.create()) {
    for (const v of message.values) {
      PBParticleSystem_Burst.encode(v, writer.uint32(10).fork()).ldelim();
    }
    return writer;
  }
  PBParticleSystem_BurstConfiguration2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal40.default.Reader ? input : import_minimal40.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBParticleSystem_BurstConfiguration();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.values.push(PBParticleSystem_Burst.decode(reader, reader.uint32()));
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBParticleSystem_BurstConfiguration2.decode = decode;
})(PBParticleSystem_BurstConfiguration || (PBParticleSystem_BurstConfiguration = {}));
function createBasePBParticleSystem_Burst() {
  return { time: 0, count: 0, cycles: void 0, interval: void 0, probability: void 0 };
}
var PBParticleSystem_Burst;
(function(PBParticleSystem_Burst2) {
  function encode(message, writer = import_minimal40.default.Writer.create()) {
    if (message.time !== 0) {
      writer.uint32(13).float(message.time);
    }
    if (message.count !== 0) {
      writer.uint32(16).uint32(message.count);
    }
    if (message.cycles !== void 0) {
      writer.uint32(24).int32(message.cycles);
    }
    if (message.interval !== void 0) {
      writer.uint32(37).float(message.interval);
    }
    if (message.probability !== void 0) {
      writer.uint32(45).float(message.probability);
    }
    return writer;
  }
  PBParticleSystem_Burst2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal40.default.Reader ? input : import_minimal40.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBParticleSystem_Burst();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.time = reader.float();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.count = reader.uint32();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.cycles = reader.int32();
          continue;
        case 4:
          if (tag !== 37) {
            break;
          }
          message.interval = reader.float();
          continue;
        case 5:
          if (tag !== 45) {
            break;
          }
          message.probability = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBParticleSystem_Burst2.decode = decode;
})(PBParticleSystem_Burst || (PBParticleSystem_Burst = {}));

// node_modules/@dcl/ecs/dist/components/generated/ParticleSystem.gen.js
var ParticleSystemSchema = {
  COMPONENT_ID: 1217,
  serialize(value, builder) {
    const writer = PBParticleSystem.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBParticleSystem.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBParticleSystem.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBParticleSystem"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/physics_combined_force.gen.js
var import_minimal41 = __toESM(require_minimal2());
function createBasePBPhysicsCombinedForce() {
  return { vector: void 0 };
}
var PBPhysicsCombinedForce;
(function(PBPhysicsCombinedForce2) {
  function encode(message, writer = import_minimal41.default.Writer.create()) {
    if (message.vector !== void 0) {
      Vector32.encode(message.vector, writer.uint32(10).fork()).ldelim();
    }
    return writer;
  }
  PBPhysicsCombinedForce2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal41.default.Reader ? input : import_minimal41.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBPhysicsCombinedForce();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.vector = Vector32.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBPhysicsCombinedForce2.decode = decode;
})(PBPhysicsCombinedForce || (PBPhysicsCombinedForce = {}));

// node_modules/@dcl/ecs/dist/components/generated/PhysicsCombinedForce.gen.js
var PhysicsCombinedForceSchema = {
  COMPONENT_ID: 1216,
  serialize(value, builder) {
    const writer = PBPhysicsCombinedForce.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBPhysicsCombinedForce.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBPhysicsCombinedForce.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBPhysicsCombinedForce"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/physics_combined_impulse.gen.js
var import_minimal42 = __toESM(require_minimal2());
function createBasePBPhysicsCombinedImpulse() {
  return { vector: void 0, eventId: 0 };
}
var PBPhysicsCombinedImpulse;
(function(PBPhysicsCombinedImpulse2) {
  function encode(message, writer = import_minimal42.default.Writer.create()) {
    if (message.vector !== void 0) {
      Vector32.encode(message.vector, writer.uint32(10).fork()).ldelim();
    }
    if (message.eventId !== 0) {
      writer.uint32(16).uint32(message.eventId);
    }
    return writer;
  }
  PBPhysicsCombinedImpulse2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal42.default.Reader ? input : import_minimal42.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBPhysicsCombinedImpulse();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.vector = Vector32.decode(reader, reader.uint32());
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.eventId = reader.uint32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBPhysicsCombinedImpulse2.decode = decode;
})(PBPhysicsCombinedImpulse || (PBPhysicsCombinedImpulse = {}));

// node_modules/@dcl/ecs/dist/components/generated/PhysicsCombinedImpulse.gen.js
var PhysicsCombinedImpulseSchema = {
  COMPONENT_ID: 1215,
  serialize(value, builder) {
    const writer = PBPhysicsCombinedImpulse.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBPhysicsCombinedImpulse.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBPhysicsCombinedImpulse.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBPhysicsCombinedImpulse"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/player_identity_data.gen.js
var import_minimal43 = __toESM(require_minimal2());
function createBasePBPlayerIdentityData() {
  return { address: "", isGuest: false };
}
var PBPlayerIdentityData;
(function(PBPlayerIdentityData2) {
  function encode(message, writer = import_minimal43.default.Writer.create()) {
    if (message.address !== "") {
      writer.uint32(10).string(message.address);
    }
    if (message.isGuest === true) {
      writer.uint32(24).bool(message.isGuest);
    }
    return writer;
  }
  PBPlayerIdentityData2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal43.default.Reader ? input : import_minimal43.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBPlayerIdentityData();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.address = reader.string();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.isGuest = reader.bool();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBPlayerIdentityData2.decode = decode;
})(PBPlayerIdentityData || (PBPlayerIdentityData = {}));

// node_modules/@dcl/ecs/dist/components/generated/PlayerIdentityData.gen.js
var PlayerIdentityDataSchema = {
  COMPONENT_ID: 1089,
  serialize(value, builder) {
    const writer = PBPlayerIdentityData.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBPlayerIdentityData.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBPlayerIdentityData.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBPlayerIdentityData"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/pointer_events.gen.js
var import_minimal44 = __toESM(require_minimal2());
function createBasePBPointerEvents() {
  return { pointerEvents: [] };
}
var PBPointerEvents;
(function(PBPointerEvents2) {
  function encode(message, writer = import_minimal44.default.Writer.create()) {
    for (const v of message.pointerEvents) {
      PBPointerEvents_Entry.encode(v, writer.uint32(10).fork()).ldelim();
    }
    return writer;
  }
  PBPointerEvents2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal44.default.Reader ? input : import_minimal44.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBPointerEvents();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.pointerEvents.push(PBPointerEvents_Entry.decode(reader, reader.uint32()));
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBPointerEvents2.decode = decode;
})(PBPointerEvents || (PBPointerEvents = {}));
function createBasePBPointerEvents_Info() {
  return {
    button: void 0,
    hoverText: void 0,
    maxDistance: void 0,
    showFeedback: void 0,
    showHighlight: void 0,
    maxPlayerDistance: void 0,
    priority: void 0,
    maxCameraDistance: void 0
  };
}
var PBPointerEvents_Info;
(function(PBPointerEvents_Info2) {
  function encode(message, writer = import_minimal44.default.Writer.create()) {
    if (message.button !== void 0) {
      writer.uint32(8).int32(message.button);
    }
    if (message.hoverText !== void 0) {
      writer.uint32(18).string(message.hoverText);
    }
    if (message.maxDistance !== void 0) {
      writer.uint32(29).float(message.maxDistance);
    }
    if (message.showFeedback !== void 0) {
      writer.uint32(32).bool(message.showFeedback);
    }
    if (message.showHighlight !== void 0) {
      writer.uint32(40).bool(message.showHighlight);
    }
    if (message.maxPlayerDistance !== void 0) {
      writer.uint32(53).float(message.maxPlayerDistance);
    }
    if (message.priority !== void 0) {
      writer.uint32(56).uint32(message.priority);
    }
    if (message.maxCameraDistance !== void 0) {
      writer.uint32(69).float(message.maxCameraDistance);
    }
    return writer;
  }
  PBPointerEvents_Info2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal44.default.Reader ? input : import_minimal44.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBPointerEvents_Info();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.button = reader.int32();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.hoverText = reader.string();
          continue;
        case 3:
          if (tag !== 29) {
            break;
          }
          message.maxDistance = reader.float();
          continue;
        case 4:
          if (tag !== 32) {
            break;
          }
          message.showFeedback = reader.bool();
          continue;
        case 5:
          if (tag !== 40) {
            break;
          }
          message.showHighlight = reader.bool();
          continue;
        case 6:
          if (tag !== 53) {
            break;
          }
          message.maxPlayerDistance = reader.float();
          continue;
        case 7:
          if (tag !== 56) {
            break;
          }
          message.priority = reader.uint32();
          continue;
        case 8:
          if (tag !== 69) {
            break;
          }
          message.maxCameraDistance = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBPointerEvents_Info2.decode = decode;
})(PBPointerEvents_Info || (PBPointerEvents_Info = {}));
function createBasePBPointerEvents_Entry() {
  return { eventType: 0, eventInfo: void 0, interactionType: void 0 };
}
var PBPointerEvents_Entry;
(function(PBPointerEvents_Entry2) {
  function encode(message, writer = import_minimal44.default.Writer.create()) {
    if (message.eventType !== 0) {
      writer.uint32(8).int32(message.eventType);
    }
    if (message.eventInfo !== void 0) {
      PBPointerEvents_Info.encode(message.eventInfo, writer.uint32(18).fork()).ldelim();
    }
    if (message.interactionType !== void 0) {
      writer.uint32(24).int32(message.interactionType);
    }
    return writer;
  }
  PBPointerEvents_Entry2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal44.default.Reader ? input : import_minimal44.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBPointerEvents_Entry();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.eventType = reader.int32();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.eventInfo = PBPointerEvents_Info.decode(reader, reader.uint32());
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.interactionType = reader.int32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBPointerEvents_Entry2.decode = decode;
})(PBPointerEvents_Entry || (PBPointerEvents_Entry = {}));

// node_modules/@dcl/ecs/dist/components/generated/PointerEvents.gen.js
var PointerEventsSchema = {
  COMPONENT_ID: 1062,
  serialize(value, builder) {
    const writer = PBPointerEvents.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBPointerEvents.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBPointerEvents.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBPointerEvents"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/pointer_events_result.gen.js
var import_minimal46 = __toESM(require_minimal2());

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/common/raycast_hit.gen.js
var import_minimal45 = __toESM(require_minimal2());
function createBaseRaycastHit() {
  return {
    position: void 0,
    globalOrigin: void 0,
    direction: void 0,
    normalHit: void 0,
    length: 0,
    meshName: void 0,
    entityId: void 0
  };
}
var RaycastHit;
(function(RaycastHit2) {
  function encode(message, writer = import_minimal45.default.Writer.create()) {
    if (message.position !== void 0) {
      Vector32.encode(message.position, writer.uint32(10).fork()).ldelim();
    }
    if (message.globalOrigin !== void 0) {
      Vector32.encode(message.globalOrigin, writer.uint32(18).fork()).ldelim();
    }
    if (message.direction !== void 0) {
      Vector32.encode(message.direction, writer.uint32(26).fork()).ldelim();
    }
    if (message.normalHit !== void 0) {
      Vector32.encode(message.normalHit, writer.uint32(34).fork()).ldelim();
    }
    if (message.length !== 0) {
      writer.uint32(45).float(message.length);
    }
    if (message.meshName !== void 0) {
      writer.uint32(50).string(message.meshName);
    }
    if (message.entityId !== void 0) {
      writer.uint32(56).uint32(message.entityId);
    }
    return writer;
  }
  RaycastHit2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal45.default.Reader ? input : import_minimal45.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseRaycastHit();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.position = Vector32.decode(reader, reader.uint32());
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.globalOrigin = Vector32.decode(reader, reader.uint32());
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.direction = Vector32.decode(reader, reader.uint32());
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.normalHit = Vector32.decode(reader, reader.uint32());
          continue;
        case 5:
          if (tag !== 45) {
            break;
          }
          message.length = reader.float();
          continue;
        case 6:
          if (tag !== 50) {
            break;
          }
          message.meshName = reader.string();
          continue;
        case 7:
          if (tag !== 56) {
            break;
          }
          message.entityId = reader.uint32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  RaycastHit2.decode = decode;
})(RaycastHit || (RaycastHit = {}));

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/pointer_events_result.gen.js
function createBasePBPointerEventsResult() {
  return { button: 0, hit: void 0, state: 0, timestamp: 0, analog: void 0, tickNumber: 0 };
}
var PBPointerEventsResult;
(function(PBPointerEventsResult2) {
  function encode(message, writer = import_minimal46.default.Writer.create()) {
    if (message.button !== 0) {
      writer.uint32(8).int32(message.button);
    }
    if (message.hit !== void 0) {
      RaycastHit.encode(message.hit, writer.uint32(18).fork()).ldelim();
    }
    if (message.state !== 0) {
      writer.uint32(32).int32(message.state);
    }
    if (message.timestamp !== 0) {
      writer.uint32(40).uint32(message.timestamp);
    }
    if (message.analog !== void 0) {
      writer.uint32(53).float(message.analog);
    }
    if (message.tickNumber !== 0) {
      writer.uint32(56).uint32(message.tickNumber);
    }
    return writer;
  }
  PBPointerEventsResult2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal46.default.Reader ? input : import_minimal46.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBPointerEventsResult();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.button = reader.int32();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.hit = RaycastHit.decode(reader, reader.uint32());
          continue;
        case 4:
          if (tag !== 32) {
            break;
          }
          message.state = reader.int32();
          continue;
        case 5:
          if (tag !== 40) {
            break;
          }
          message.timestamp = reader.uint32();
          continue;
        case 6:
          if (tag !== 53) {
            break;
          }
          message.analog = reader.float();
          continue;
        case 7:
          if (tag !== 56) {
            break;
          }
          message.tickNumber = reader.uint32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBPointerEventsResult2.decode = decode;
})(PBPointerEventsResult || (PBPointerEventsResult = {}));

// node_modules/@dcl/ecs/dist/components/generated/PointerEventsResult.gen.js
var PointerEventsResultSchema = {
  COMPONENT_ID: 1063,
  serialize(value, builder) {
    const writer = PBPointerEventsResult.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBPointerEventsResult.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBPointerEventsResult.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBPointerEventsResult"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/pointer_lock.gen.js
var import_minimal47 = __toESM(require_minimal2());
function createBasePBPointerLock() {
  return { isPointerLocked: false };
}
var PBPointerLock;
(function(PBPointerLock2) {
  function encode(message, writer = import_minimal47.default.Writer.create()) {
    if (message.isPointerLocked === true) {
      writer.uint32(8).bool(message.isPointerLocked);
    }
    return writer;
  }
  PBPointerLock2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal47.default.Reader ? input : import_minimal47.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBPointerLock();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.isPointerLocked = reader.bool();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBPointerLock2.decode = decode;
})(PBPointerLock || (PBPointerLock = {}));

// node_modules/@dcl/ecs/dist/components/generated/PointerLock.gen.js
var PointerLockSchema = {
  COMPONENT_ID: 1074,
  serialize(value, builder) {
    const writer = PBPointerLock.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBPointerLock.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBPointerLock.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBPointerLock"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/primary_pointer_info.gen.js
var import_minimal48 = __toESM(require_minimal2());
var PointerType;
(function(PointerType2) {
  PointerType2[PointerType2["POT_NONE"] = 0] = "POT_NONE";
  PointerType2[PointerType2["POT_MOUSE"] = 1] = "POT_MOUSE";
  PointerType2[PointerType2["POT_PAD"] = 2] = "POT_PAD";
  PointerType2[PointerType2["POT_TOUCH"] = 3] = "POT_TOUCH";
  PointerType2[PointerType2["POT_WAND"] = 4] = "POT_WAND";
})(PointerType || (PointerType = {}));
function createBasePBPrimaryPointerInfo() {
  return { pointerType: void 0, screenCoordinates: void 0, screenDelta: void 0, worldRayDirection: void 0 };
}
var PBPrimaryPointerInfo;
(function(PBPrimaryPointerInfo2) {
  function encode(message, writer = import_minimal48.default.Writer.create()) {
    if (message.pointerType !== void 0) {
      writer.uint32(8).int32(message.pointerType);
    }
    if (message.screenCoordinates !== void 0) {
      Vector22.encode(message.screenCoordinates, writer.uint32(18).fork()).ldelim();
    }
    if (message.screenDelta !== void 0) {
      Vector22.encode(message.screenDelta, writer.uint32(26).fork()).ldelim();
    }
    if (message.worldRayDirection !== void 0) {
      Vector32.encode(message.worldRayDirection, writer.uint32(34).fork()).ldelim();
    }
    return writer;
  }
  PBPrimaryPointerInfo2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal48.default.Reader ? input : import_minimal48.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBPrimaryPointerInfo();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.pointerType = reader.int32();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.screenCoordinates = Vector22.decode(reader, reader.uint32());
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.screenDelta = Vector22.decode(reader, reader.uint32());
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.worldRayDirection = Vector32.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBPrimaryPointerInfo2.decode = decode;
})(PBPrimaryPointerInfo || (PBPrimaryPointerInfo = {}));

// node_modules/@dcl/ecs/dist/components/generated/PrimaryPointerInfo.gen.js
var PrimaryPointerInfoSchema = {
  COMPONENT_ID: 1209,
  serialize(value, builder) {
    const writer = PBPrimaryPointerInfo.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBPrimaryPointerInfo.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBPrimaryPointerInfo.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBPrimaryPointerInfo"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/raycast.gen.js
var import_minimal49 = __toESM(require_minimal2());
var RaycastQueryType;
(function(RaycastQueryType2) {
  RaycastQueryType2[RaycastQueryType2["RQT_HIT_FIRST"] = 0] = "RQT_HIT_FIRST";
  RaycastQueryType2[RaycastQueryType2["RQT_QUERY_ALL"] = 1] = "RQT_QUERY_ALL";
  RaycastQueryType2[RaycastQueryType2["RQT_NONE"] = 2] = "RQT_NONE";
})(RaycastQueryType || (RaycastQueryType = {}));
var RaycastShape;
(function(RaycastShape2) {
  RaycastShape2[RaycastShape2["RS_RAY"] = 0] = "RS_RAY";
  RaycastShape2[RaycastShape2["RS_AVATAR"] = 1] = "RS_AVATAR";
})(RaycastShape || (RaycastShape = {}));
function createBasePBRaycast() {
  return {
    timestamp: void 0,
    originOffset: void 0,
    direction: void 0,
    maxDistance: 0,
    queryType: 0,
    continuous: void 0,
    collisionMask: void 0,
    shape: void 0,
    includeWorld: void 0
  };
}
var PBRaycast;
(function(PBRaycast2) {
  function encode(message, writer = import_minimal49.default.Writer.create()) {
    if (message.timestamp !== void 0) {
      writer.uint32(8).uint32(message.timestamp);
    }
    if (message.originOffset !== void 0) {
      Vector32.encode(message.originOffset, writer.uint32(18).fork()).ldelim();
    }
    switch (message.direction?.$case) {
      case "localDirection":
        Vector32.encode(message.direction.localDirection, writer.uint32(50).fork()).ldelim();
        break;
      case "globalDirection":
        Vector32.encode(message.direction.globalDirection, writer.uint32(26).fork()).ldelim();
        break;
      case "globalTarget":
        Vector32.encode(message.direction.globalTarget, writer.uint32(58).fork()).ldelim();
        break;
      case "targetEntity":
        writer.uint32(80).uint32(message.direction.targetEntity);
        break;
    }
    if (message.maxDistance !== 0) {
      writer.uint32(37).float(message.maxDistance);
    }
    if (message.queryType !== 0) {
      writer.uint32(40).int32(message.queryType);
    }
    if (message.continuous !== void 0) {
      writer.uint32(64).bool(message.continuous);
    }
    if (message.collisionMask !== void 0) {
      writer.uint32(72).uint32(message.collisionMask);
    }
    if (message.shape !== void 0) {
      writer.uint32(88).int32(message.shape);
    }
    if (message.includeWorld !== void 0) {
      writer.uint32(96).bool(message.includeWorld);
    }
    return writer;
  }
  PBRaycast2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal49.default.Reader ? input : import_minimal49.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBRaycast();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.timestamp = reader.uint32();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.originOffset = Vector32.decode(reader, reader.uint32());
          continue;
        case 6:
          if (tag !== 50) {
            break;
          }
          message.direction = { $case: "localDirection", localDirection: Vector32.decode(reader, reader.uint32()) };
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.direction = { $case: "globalDirection", globalDirection: Vector32.decode(reader, reader.uint32()) };
          continue;
        case 7:
          if (tag !== 58) {
            break;
          }
          message.direction = { $case: "globalTarget", globalTarget: Vector32.decode(reader, reader.uint32()) };
          continue;
        case 10:
          if (tag !== 80) {
            break;
          }
          message.direction = { $case: "targetEntity", targetEntity: reader.uint32() };
          continue;
        case 4:
          if (tag !== 37) {
            break;
          }
          message.maxDistance = reader.float();
          continue;
        case 5:
          if (tag !== 40) {
            break;
          }
          message.queryType = reader.int32();
          continue;
        case 8:
          if (tag !== 64) {
            break;
          }
          message.continuous = reader.bool();
          continue;
        case 9:
          if (tag !== 72) {
            break;
          }
          message.collisionMask = reader.uint32();
          continue;
        case 11:
          if (tag !== 88) {
            break;
          }
          message.shape = reader.int32();
          continue;
        case 12:
          if (tag !== 96) {
            break;
          }
          message.includeWorld = reader.bool();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBRaycast2.decode = decode;
})(PBRaycast || (PBRaycast = {}));

// node_modules/@dcl/ecs/dist/components/generated/Raycast.gen.js
var RaycastSchema = {
  COMPONENT_ID: 1067,
  serialize(value, builder) {
    const writer = PBRaycast.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBRaycast.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBRaycast.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBRaycast"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/raycast_result.gen.js
var import_minimal50 = __toESM(require_minimal2());
function createBasePBRaycastResult() {
  return { timestamp: void 0, globalOrigin: void 0, direction: void 0, hits: [], tickNumber: 0 };
}
var PBRaycastResult;
(function(PBRaycastResult2) {
  function encode(message, writer = import_minimal50.default.Writer.create()) {
    if (message.timestamp !== void 0) {
      writer.uint32(8).uint32(message.timestamp);
    }
    if (message.globalOrigin !== void 0) {
      Vector32.encode(message.globalOrigin, writer.uint32(18).fork()).ldelim();
    }
    if (message.direction !== void 0) {
      Vector32.encode(message.direction, writer.uint32(26).fork()).ldelim();
    }
    for (const v of message.hits) {
      RaycastHit.encode(v, writer.uint32(34).fork()).ldelim();
    }
    if (message.tickNumber !== 0) {
      writer.uint32(40).uint32(message.tickNumber);
    }
    return writer;
  }
  PBRaycastResult2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal50.default.Reader ? input : import_minimal50.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBRaycastResult();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.timestamp = reader.uint32();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.globalOrigin = Vector32.decode(reader, reader.uint32());
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.direction = Vector32.decode(reader, reader.uint32());
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.hits.push(RaycastHit.decode(reader, reader.uint32()));
          continue;
        case 5:
          if (tag !== 40) {
            break;
          }
          message.tickNumber = reader.uint32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBRaycastResult2.decode = decode;
})(PBRaycastResult || (PBRaycastResult = {}));

// node_modules/@dcl/ecs/dist/components/generated/RaycastResult.gen.js
var RaycastResultSchema = {
  COMPONENT_ID: 1068,
  serialize(value, builder) {
    const writer = PBRaycastResult.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBRaycastResult.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBRaycastResult.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBRaycastResult"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/realm_info.gen.js
var import_minimal51 = __toESM(require_minimal2());
function createBasePBRealmInfo() {
  return {
    baseUrl: "",
    realmName: "",
    networkId: 0,
    commsAdapter: "",
    isPreview: false,
    room: void 0,
    isConnectedSceneRoom: void 0
  };
}
var PBRealmInfo;
(function(PBRealmInfo2) {
  function encode(message, writer = import_minimal51.default.Writer.create()) {
    if (message.baseUrl !== "") {
      writer.uint32(10).string(message.baseUrl);
    }
    if (message.realmName !== "") {
      writer.uint32(18).string(message.realmName);
    }
    if (message.networkId !== 0) {
      writer.uint32(24).int32(message.networkId);
    }
    if (message.commsAdapter !== "") {
      writer.uint32(34).string(message.commsAdapter);
    }
    if (message.isPreview === true) {
      writer.uint32(40).bool(message.isPreview);
    }
    if (message.room !== void 0) {
      writer.uint32(50).string(message.room);
    }
    if (message.isConnectedSceneRoom !== void 0) {
      writer.uint32(56).bool(message.isConnectedSceneRoom);
    }
    return writer;
  }
  PBRealmInfo2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal51.default.Reader ? input : import_minimal51.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBRealmInfo();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.baseUrl = reader.string();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.realmName = reader.string();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.networkId = reader.int32();
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.commsAdapter = reader.string();
          continue;
        case 5:
          if (tag !== 40) {
            break;
          }
          message.isPreview = reader.bool();
          continue;
        case 6:
          if (tag !== 50) {
            break;
          }
          message.room = reader.string();
          continue;
        case 7:
          if (tag !== 56) {
            break;
          }
          message.isConnectedSceneRoom = reader.bool();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBRealmInfo2.decode = decode;
})(PBRealmInfo || (PBRealmInfo = {}));

// node_modules/@dcl/ecs/dist/components/generated/RealmInfo.gen.js
var RealmInfoSchema = {
  COMPONENT_ID: 1106,
  serialize(value, builder) {
    const writer = PBRealmInfo.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBRealmInfo.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBRealmInfo.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBRealmInfo"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/skybox.gen.js
var import_minimal52 = __toESM(require_minimal2());
function createBasePBSkybox() {
  return { skyboxTexture: void 0, skyColors: void 0, clouds: void 0, stars: void 0 };
}
var PBSkybox;
(function(PBSkybox2) {
  function encode(message, writer = import_minimal52.default.Writer.create()) {
    if (message.skyboxTexture !== void 0) {
      writer.uint32(10).string(message.skyboxTexture);
    }
    if (message.skyColors !== void 0) {
      PBSkybox_SkyColors.encode(message.skyColors, writer.uint32(18).fork()).ldelim();
    }
    if (message.clouds !== void 0) {
      PBSkybox_Clouds.encode(message.clouds, writer.uint32(26).fork()).ldelim();
    }
    if (message.stars !== void 0) {
      PBSkybox_Stars.encode(message.stars, writer.uint32(34).fork()).ldelim();
    }
    return writer;
  }
  PBSkybox2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal52.default.Reader ? input : import_minimal52.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBSkybox();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.skyboxTexture = reader.string();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.skyColors = PBSkybox_SkyColors.decode(reader, reader.uint32());
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.clouds = PBSkybox_Clouds.decode(reader, reader.uint32());
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.stars = PBSkybox_Stars.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBSkybox2.decode = decode;
})(PBSkybox || (PBSkybox = {}));
function createBasePBSkybox_SkyColors() {
  return { zenith: void 0, horizon: void 0, nadir: void 0, rim: void 0 };
}
var PBSkybox_SkyColors;
(function(PBSkybox_SkyColors2) {
  function encode(message, writer = import_minimal52.default.Writer.create()) {
    if (message.zenith !== void 0) {
      ColorGradient.encode(message.zenith, writer.uint32(10).fork()).ldelim();
    }
    if (message.horizon !== void 0) {
      ColorGradient.encode(message.horizon, writer.uint32(18).fork()).ldelim();
    }
    if (message.nadir !== void 0) {
      ColorGradient.encode(message.nadir, writer.uint32(26).fork()).ldelim();
    }
    if (message.rim !== void 0) {
      ColorGradient.encode(message.rim, writer.uint32(34).fork()).ldelim();
    }
    return writer;
  }
  PBSkybox_SkyColors2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal52.default.Reader ? input : import_minimal52.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBSkybox_SkyColors();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.zenith = ColorGradient.decode(reader, reader.uint32());
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.horizon = ColorGradient.decode(reader, reader.uint32());
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.nadir = ColorGradient.decode(reader, reader.uint32());
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.rim = ColorGradient.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBSkybox_SkyColors2.decode = decode;
})(PBSkybox_SkyColors || (PBSkybox_SkyColors = {}));
function createBasePBSkybox_Clouds() {
  return { opacity: void 0, speed: void 0, color: void 0 };
}
var PBSkybox_Clouds;
(function(PBSkybox_Clouds2) {
  function encode(message, writer = import_minimal52.default.Writer.create()) {
    if (message.opacity !== void 0) {
      writer.uint32(13).float(message.opacity);
    }
    if (message.speed !== void 0) {
      writer.uint32(21).float(message.speed);
    }
    if (message.color !== void 0) {
      ColorGradient.encode(message.color, writer.uint32(26).fork()).ldelim();
    }
    return writer;
  }
  PBSkybox_Clouds2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal52.default.Reader ? input : import_minimal52.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBSkybox_Clouds();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.opacity = reader.float();
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.speed = reader.float();
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.color = ColorGradient.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBSkybox_Clouds2.decode = decode;
})(PBSkybox_Clouds || (PBSkybox_Clouds = {}));
function createBasePBSkybox_Stars() {
  return { brightness: void 0 };
}
var PBSkybox_Stars;
(function(PBSkybox_Stars2) {
  function encode(message, writer = import_minimal52.default.Writer.create()) {
    if (message.brightness !== void 0) {
      writer.uint32(13).float(message.brightness);
    }
    return writer;
  }
  PBSkybox_Stars2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal52.default.Reader ? input : import_minimal52.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBSkybox_Stars();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.brightness = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBSkybox_Stars2.decode = decode;
})(PBSkybox_Stars || (PBSkybox_Stars = {}));

// node_modules/@dcl/ecs/dist/components/generated/Skybox.gen.js
var SkyboxSchema = {
  COMPONENT_ID: 1223,
  serialize(value, builder) {
    const writer = PBSkybox.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBSkybox.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBSkybox.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBSkybox"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/skybox_time.gen.js
var import_minimal53 = __toESM(require_minimal2());
var TransitionMode;
(function(TransitionMode2) {
  TransitionMode2[TransitionMode2["TM_FORWARD"] = 0] = "TM_FORWARD";
  TransitionMode2[TransitionMode2["TM_BACKWARD"] = 1] = "TM_BACKWARD";
})(TransitionMode || (TransitionMode = {}));
function createBasePBSkyboxTime() {
  return { fixedTime: 0, transitionMode: void 0 };
}
var PBSkyboxTime;
(function(PBSkyboxTime2) {
  function encode(message, writer = import_minimal53.default.Writer.create()) {
    if (message.fixedTime !== 0) {
      writer.uint32(8).uint32(message.fixedTime);
    }
    if (message.transitionMode !== void 0) {
      writer.uint32(16).int32(message.transitionMode);
    }
    return writer;
  }
  PBSkyboxTime2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal53.default.Reader ? input : import_minimal53.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBSkyboxTime();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.fixedTime = reader.uint32();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.transitionMode = reader.int32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBSkyboxTime2.decode = decode;
})(PBSkyboxTime || (PBSkyboxTime = {}));

// node_modules/@dcl/ecs/dist/components/generated/SkyboxTime.gen.js
var SkyboxTimeSchema = {
  COMPONENT_ID: 1210,
  serialize(value, builder) {
    const writer = PBSkyboxTime.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBSkyboxTime.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBSkyboxTime.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBSkyboxTime"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/sun.gen.js
var import_minimal54 = __toESM(require_minimal2());
function createBasePBSun() {
  return { color: void 0, visible: void 0, intensity: void 0, direction: void 0 };
}
var PBSun;
(function(PBSun2) {
  function encode(message, writer = import_minimal54.default.Writer.create()) {
    if (message.color !== void 0) {
      ColorGradient.encode(message.color, writer.uint32(10).fork()).ldelim();
    }
    if (message.visible !== void 0) {
      writer.uint32(16).bool(message.visible);
    }
    if (message.intensity !== void 0) {
      writer.uint32(29).float(message.intensity);
    }
    if (message.direction !== void 0) {
      Vector32.encode(message.direction, writer.uint32(34).fork()).ldelim();
    }
    return writer;
  }
  PBSun2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal54.default.Reader ? input : import_minimal54.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBSun();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.color = ColorGradient.decode(reader, reader.uint32());
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.visible = reader.bool();
          continue;
        case 3:
          if (tag !== 29) {
            break;
          }
          message.intensity = reader.float();
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.direction = Vector32.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBSun2.decode = decode;
})(PBSun || (PBSun = {}));

// node_modules/@dcl/ecs/dist/components/generated/Sun.gen.js
var SunSchema = {
  COMPONENT_ID: 1224,
  serialize(value, builder) {
    const writer = PBSun.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBSun.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBSun.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBSun"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/text_shape.gen.js
var import_minimal55 = __toESM(require_minimal2());
function createBasePBTextShape() {
  return {
    text: "",
    font: void 0,
    fontSize: void 0,
    fontAutoSize: void 0,
    textAlign: void 0,
    width: void 0,
    height: void 0,
    paddingTop: void 0,
    paddingRight: void 0,
    paddingBottom: void 0,
    paddingLeft: void 0,
    lineSpacing: void 0,
    lineCount: void 0,
    textWrapping: void 0,
    shadowBlur: void 0,
    shadowOffsetX: void 0,
    shadowOffsetY: void 0,
    outlineWidth: void 0,
    shadowColor: void 0,
    outlineColor: void 0,
    textColor: void 0,
    fontSrc: void 0
  };
}
var PBTextShape;
(function(PBTextShape2) {
  function encode(message, writer = import_minimal55.default.Writer.create()) {
    if (message.text !== "") {
      writer.uint32(10).string(message.text);
    }
    if (message.font !== void 0) {
      writer.uint32(16).int32(message.font);
    }
    if (message.fontSize !== void 0) {
      writer.uint32(29).float(message.fontSize);
    }
    if (message.fontAutoSize !== void 0) {
      writer.uint32(32).bool(message.fontAutoSize);
    }
    if (message.textAlign !== void 0) {
      writer.uint32(40).int32(message.textAlign);
    }
    if (message.width !== void 0) {
      writer.uint32(53).float(message.width);
    }
    if (message.height !== void 0) {
      writer.uint32(61).float(message.height);
    }
    if (message.paddingTop !== void 0) {
      writer.uint32(69).float(message.paddingTop);
    }
    if (message.paddingRight !== void 0) {
      writer.uint32(77).float(message.paddingRight);
    }
    if (message.paddingBottom !== void 0) {
      writer.uint32(85).float(message.paddingBottom);
    }
    if (message.paddingLeft !== void 0) {
      writer.uint32(93).float(message.paddingLeft);
    }
    if (message.lineSpacing !== void 0) {
      writer.uint32(101).float(message.lineSpacing);
    }
    if (message.lineCount !== void 0) {
      writer.uint32(104).int32(message.lineCount);
    }
    if (message.textWrapping !== void 0) {
      writer.uint32(112).bool(message.textWrapping);
    }
    if (message.shadowBlur !== void 0) {
      writer.uint32(125).float(message.shadowBlur);
    }
    if (message.shadowOffsetX !== void 0) {
      writer.uint32(133).float(message.shadowOffsetX);
    }
    if (message.shadowOffsetY !== void 0) {
      writer.uint32(141).float(message.shadowOffsetY);
    }
    if (message.outlineWidth !== void 0) {
      writer.uint32(149).float(message.outlineWidth);
    }
    if (message.shadowColor !== void 0) {
      Color32.encode(message.shadowColor, writer.uint32(154).fork()).ldelim();
    }
    if (message.outlineColor !== void 0) {
      Color32.encode(message.outlineColor, writer.uint32(162).fork()).ldelim();
    }
    if (message.textColor !== void 0) {
      Color42.encode(message.textColor, writer.uint32(170).fork()).ldelim();
    }
    if (message.fontSrc !== void 0) {
      writer.uint32(178).string(message.fontSrc);
    }
    return writer;
  }
  PBTextShape2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal55.default.Reader ? input : import_minimal55.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBTextShape();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.text = reader.string();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.font = reader.int32();
          continue;
        case 3:
          if (tag !== 29) {
            break;
          }
          message.fontSize = reader.float();
          continue;
        case 4:
          if (tag !== 32) {
            break;
          }
          message.fontAutoSize = reader.bool();
          continue;
        case 5:
          if (tag !== 40) {
            break;
          }
          message.textAlign = reader.int32();
          continue;
        case 6:
          if (tag !== 53) {
            break;
          }
          message.width = reader.float();
          continue;
        case 7:
          if (tag !== 61) {
            break;
          }
          message.height = reader.float();
          continue;
        case 8:
          if (tag !== 69) {
            break;
          }
          message.paddingTop = reader.float();
          continue;
        case 9:
          if (tag !== 77) {
            break;
          }
          message.paddingRight = reader.float();
          continue;
        case 10:
          if (tag !== 85) {
            break;
          }
          message.paddingBottom = reader.float();
          continue;
        case 11:
          if (tag !== 93) {
            break;
          }
          message.paddingLeft = reader.float();
          continue;
        case 12:
          if (tag !== 101) {
            break;
          }
          message.lineSpacing = reader.float();
          continue;
        case 13:
          if (tag !== 104) {
            break;
          }
          message.lineCount = reader.int32();
          continue;
        case 14:
          if (tag !== 112) {
            break;
          }
          message.textWrapping = reader.bool();
          continue;
        case 15:
          if (tag !== 125) {
            break;
          }
          message.shadowBlur = reader.float();
          continue;
        case 16:
          if (tag !== 133) {
            break;
          }
          message.shadowOffsetX = reader.float();
          continue;
        case 17:
          if (tag !== 141) {
            break;
          }
          message.shadowOffsetY = reader.float();
          continue;
        case 18:
          if (tag !== 149) {
            break;
          }
          message.outlineWidth = reader.float();
          continue;
        case 19:
          if (tag !== 154) {
            break;
          }
          message.shadowColor = Color32.decode(reader, reader.uint32());
          continue;
        case 20:
          if (tag !== 162) {
            break;
          }
          message.outlineColor = Color32.decode(reader, reader.uint32());
          continue;
        case 21:
          if (tag !== 170) {
            break;
          }
          message.textColor = Color42.decode(reader, reader.uint32());
          continue;
        case 22:
          if (tag !== 178) {
            break;
          }
          message.fontSrc = reader.string();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBTextShape2.decode = decode;
})(PBTextShape || (PBTextShape = {}));

// node_modules/@dcl/ecs/dist/components/generated/TextShape.gen.js
var TextShapeSchema = {
  COMPONENT_ID: 1030,
  serialize(value, builder) {
    const writer = PBTextShape.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBTextShape.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBTextShape.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBTextShape"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/texture_camera.gen.js
var import_minimal56 = __toESM(require_minimal2());
function createBasePBTextureCamera() {
  return {
    width: void 0,
    height: void 0,
    layer: void 0,
    clearColor: void 0,
    farPlane: void 0,
    mode: void 0,
    volume: void 0
  };
}
var PBTextureCamera;
(function(PBTextureCamera2) {
  function encode(message, writer = import_minimal56.default.Writer.create()) {
    if (message.width !== void 0) {
      writer.uint32(8).uint32(message.width);
    }
    if (message.height !== void 0) {
      writer.uint32(16).uint32(message.height);
    }
    if (message.layer !== void 0) {
      writer.uint32(24).uint32(message.layer);
    }
    if (message.clearColor !== void 0) {
      Color42.encode(message.clearColor, writer.uint32(50).fork()).ldelim();
    }
    if (message.farPlane !== void 0) {
      writer.uint32(61).float(message.farPlane);
    }
    switch (message.mode?.$case) {
      case "perspective":
        Perspective.encode(message.mode.perspective, writer.uint32(66).fork()).ldelim();
        break;
      case "orthographic":
        Orthographic.encode(message.mode.orthographic, writer.uint32(74).fork()).ldelim();
        break;
    }
    if (message.volume !== void 0) {
      writer.uint32(85).float(message.volume);
    }
    return writer;
  }
  PBTextureCamera2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal56.default.Reader ? input : import_minimal56.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBTextureCamera();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.width = reader.uint32();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.height = reader.uint32();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.layer = reader.uint32();
          continue;
        case 6:
          if (tag !== 50) {
            break;
          }
          message.clearColor = Color42.decode(reader, reader.uint32());
          continue;
        case 7:
          if (tag !== 61) {
            break;
          }
          message.farPlane = reader.float();
          continue;
        case 8:
          if (tag !== 66) {
            break;
          }
          message.mode = { $case: "perspective", perspective: Perspective.decode(reader, reader.uint32()) };
          continue;
        case 9:
          if (tag !== 74) {
            break;
          }
          message.mode = { $case: "orthographic", orthographic: Orthographic.decode(reader, reader.uint32()) };
          continue;
        case 10:
          if (tag !== 85) {
            break;
          }
          message.volume = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBTextureCamera2.decode = decode;
})(PBTextureCamera || (PBTextureCamera = {}));
function createBasePerspective() {
  return { fieldOfView: void 0 };
}
var Perspective;
(function(Perspective2) {
  function encode(message, writer = import_minimal56.default.Writer.create()) {
    if (message.fieldOfView !== void 0) {
      writer.uint32(13).float(message.fieldOfView);
    }
    return writer;
  }
  Perspective2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal56.default.Reader ? input : import_minimal56.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePerspective();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.fieldOfView = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  Perspective2.decode = decode;
})(Perspective || (Perspective = {}));
function createBaseOrthographic() {
  return { verticalRange: void 0 };
}
var Orthographic;
(function(Orthographic2) {
  function encode(message, writer = import_minimal56.default.Writer.create()) {
    if (message.verticalRange !== void 0) {
      writer.uint32(13).float(message.verticalRange);
    }
    return writer;
  }
  Orthographic2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal56.default.Reader ? input : import_minimal56.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseOrthographic();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.verticalRange = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  Orthographic2.decode = decode;
})(Orthographic || (Orthographic = {}));

// node_modules/@dcl/ecs/dist/components/generated/TextureCamera.gen.js
var TextureCameraSchema = {
  COMPONENT_ID: 1207,
  serialize(value, builder) {
    const writer = PBTextureCamera.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBTextureCamera.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBTextureCamera.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBTextureCamera"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/touch_screen_controls.gen.js
var import_minimal57 = __toESM(require_minimal2());
function createBasePBTouchScreenControls() {
  return { touchInputs: [], mainAction: void 0, hideJoystick: false, hideCrosshair: false };
}
var PBTouchScreenControls;
(function(PBTouchScreenControls2) {
  function encode(message, writer = import_minimal57.default.Writer.create()) {
    for (const v of message.touchInputs) {
      PBTouchScreenControls_TouchInput.encode(v, writer.uint32(10).fork()).ldelim();
    }
    if (message.mainAction !== void 0) {
      writer.uint32(16).int32(message.mainAction);
    }
    if (message.hideJoystick === true) {
      writer.uint32(24).bool(message.hideJoystick);
    }
    if (message.hideCrosshair === true) {
      writer.uint32(32).bool(message.hideCrosshair);
    }
    return writer;
  }
  PBTouchScreenControls2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal57.default.Reader ? input : import_minimal57.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBTouchScreenControls();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.touchInputs.push(PBTouchScreenControls_TouchInput.decode(reader, reader.uint32()));
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.mainAction = reader.int32();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.hideJoystick = reader.bool();
          continue;
        case 4:
          if (tag !== 32) {
            break;
          }
          message.hideCrosshair = reader.bool();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBTouchScreenControls2.decode = decode;
})(PBTouchScreenControls || (PBTouchScreenControls = {}));
function createBasePBTouchScreenControls_TouchInput() {
  return { inputAction: 0, hide: false, icon: void 0 };
}
var PBTouchScreenControls_TouchInput;
(function(PBTouchScreenControls_TouchInput2) {
  function encode(message, writer = import_minimal57.default.Writer.create()) {
    if (message.inputAction !== 0) {
      writer.uint32(8).int32(message.inputAction);
    }
    if (message.hide === true) {
      writer.uint32(16).bool(message.hide);
    }
    if (message.icon !== void 0) {
      TextureUnion.encode(message.icon, writer.uint32(26).fork()).ldelim();
    }
    return writer;
  }
  PBTouchScreenControls_TouchInput2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal57.default.Reader ? input : import_minimal57.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBTouchScreenControls_TouchInput();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.inputAction = reader.int32();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.hide = reader.bool();
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.icon = TextureUnion.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBTouchScreenControls_TouchInput2.decode = decode;
})(PBTouchScreenControls_TouchInput || (PBTouchScreenControls_TouchInput = {}));

// node_modules/@dcl/ecs/dist/components/generated/TouchScreenControls.gen.js
var TouchScreenControlsSchema = {
  COMPONENT_ID: 1218,
  serialize(value, builder) {
    const writer = PBTouchScreenControls.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBTouchScreenControls.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBTouchScreenControls.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBTouchScreenControls"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/trigger_area.gen.js
var import_minimal58 = __toESM(require_minimal2());
var TriggerAreaMeshType;
(function(TriggerAreaMeshType2) {
  TriggerAreaMeshType2[TriggerAreaMeshType2["TAMT_BOX"] = 0] = "TAMT_BOX";
  TriggerAreaMeshType2[TriggerAreaMeshType2["TAMT_SPHERE"] = 1] = "TAMT_SPHERE";
})(TriggerAreaMeshType || (TriggerAreaMeshType = {}));
function createBasePBTriggerArea() {
  return { mesh: void 0, collisionMask: void 0 };
}
var PBTriggerArea;
(function(PBTriggerArea2) {
  function encode(message, writer = import_minimal58.default.Writer.create()) {
    if (message.mesh !== void 0) {
      writer.uint32(8).int32(message.mesh);
    }
    if (message.collisionMask !== void 0) {
      writer.uint32(16).uint32(message.collisionMask);
    }
    return writer;
  }
  PBTriggerArea2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal58.default.Reader ? input : import_minimal58.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBTriggerArea();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.mesh = reader.int32();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.collisionMask = reader.uint32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBTriggerArea2.decode = decode;
})(PBTriggerArea || (PBTriggerArea = {}));

// node_modules/@dcl/ecs/dist/components/generated/TriggerArea.gen.js
var TriggerAreaSchema = {
  COMPONENT_ID: 1060,
  serialize(value, builder) {
    const writer = PBTriggerArea.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBTriggerArea.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBTriggerArea.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBTriggerArea"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/trigger_area_result.gen.js
var import_minimal59 = __toESM(require_minimal2());
var TriggerAreaEventType;
(function(TriggerAreaEventType2) {
  TriggerAreaEventType2[TriggerAreaEventType2["TAET_ENTER"] = 0] = "TAET_ENTER";
  TriggerAreaEventType2[TriggerAreaEventType2["TAET_STAY"] = 1] = "TAET_STAY";
  TriggerAreaEventType2[TriggerAreaEventType2["TAET_EXIT"] = 2] = "TAET_EXIT";
})(TriggerAreaEventType || (TriggerAreaEventType = {}));
function createBasePBTriggerAreaResult() {
  return {
    triggeredEntity: 0,
    triggeredEntityPosition: void 0,
    triggeredEntityRotation: void 0,
    eventType: 0,
    timestamp: 0,
    trigger: void 0
  };
}
var PBTriggerAreaResult;
(function(PBTriggerAreaResult2) {
  function encode(message, writer = import_minimal59.default.Writer.create()) {
    if (message.triggeredEntity !== 0) {
      writer.uint32(8).uint32(message.triggeredEntity);
    }
    if (message.triggeredEntityPosition !== void 0) {
      Vector32.encode(message.triggeredEntityPosition, writer.uint32(18).fork()).ldelim();
    }
    if (message.triggeredEntityRotation !== void 0) {
      Quaternion2.encode(message.triggeredEntityRotation, writer.uint32(26).fork()).ldelim();
    }
    if (message.eventType !== 0) {
      writer.uint32(32).int32(message.eventType);
    }
    if (message.timestamp !== 0) {
      writer.uint32(40).uint32(message.timestamp);
    }
    if (message.trigger !== void 0) {
      PBTriggerAreaResult_Trigger.encode(message.trigger, writer.uint32(50).fork()).ldelim();
    }
    return writer;
  }
  PBTriggerAreaResult2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal59.default.Reader ? input : import_minimal59.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBTriggerAreaResult();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.triggeredEntity = reader.uint32();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.triggeredEntityPosition = Vector32.decode(reader, reader.uint32());
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.triggeredEntityRotation = Quaternion2.decode(reader, reader.uint32());
          continue;
        case 4:
          if (tag !== 32) {
            break;
          }
          message.eventType = reader.int32();
          continue;
        case 5:
          if (tag !== 40) {
            break;
          }
          message.timestamp = reader.uint32();
          continue;
        case 6:
          if (tag !== 50) {
            break;
          }
          message.trigger = PBTriggerAreaResult_Trigger.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBTriggerAreaResult2.decode = decode;
})(PBTriggerAreaResult || (PBTriggerAreaResult = {}));
function createBasePBTriggerAreaResult_Trigger() {
  return { entity: 0, layers: 0, position: void 0, rotation: void 0, scale: void 0 };
}
var PBTriggerAreaResult_Trigger;
(function(PBTriggerAreaResult_Trigger2) {
  function encode(message, writer = import_minimal59.default.Writer.create()) {
    if (message.entity !== 0) {
      writer.uint32(8).uint32(message.entity);
    }
    if (message.layers !== 0) {
      writer.uint32(16).uint32(message.layers);
    }
    if (message.position !== void 0) {
      Vector32.encode(message.position, writer.uint32(26).fork()).ldelim();
    }
    if (message.rotation !== void 0) {
      Quaternion2.encode(message.rotation, writer.uint32(34).fork()).ldelim();
    }
    if (message.scale !== void 0) {
      Vector32.encode(message.scale, writer.uint32(42).fork()).ldelim();
    }
    return writer;
  }
  PBTriggerAreaResult_Trigger2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal59.default.Reader ? input : import_minimal59.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBTriggerAreaResult_Trigger();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.entity = reader.uint32();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.layers = reader.uint32();
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.position = Vector32.decode(reader, reader.uint32());
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.rotation = Quaternion2.decode(reader, reader.uint32());
          continue;
        case 5:
          if (tag !== 42) {
            break;
          }
          message.scale = Vector32.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBTriggerAreaResult_Trigger2.decode = decode;
})(PBTriggerAreaResult_Trigger || (PBTriggerAreaResult_Trigger = {}));

// node_modules/@dcl/ecs/dist/components/generated/TriggerAreaResult.gen.js
var TriggerAreaResultSchema = {
  COMPONENT_ID: 1061,
  serialize(value, builder) {
    const writer = PBTriggerAreaResult.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBTriggerAreaResult.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBTriggerAreaResult.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBTriggerAreaResult"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/tween.gen.js
var import_minimal60 = __toESM(require_minimal2());
var TextureMovementType;
(function(TextureMovementType2) {
  TextureMovementType2[TextureMovementType2["TMT_OFFSET"] = 0] = "TMT_OFFSET";
  TextureMovementType2[TextureMovementType2["TMT_TILING"] = 1] = "TMT_TILING";
})(TextureMovementType || (TextureMovementType = {}));
var EasingFunction2;
(function(EasingFunction3) {
  EasingFunction3[EasingFunction3["EF_LINEAR"] = 0] = "EF_LINEAR";
  EasingFunction3[EasingFunction3["EF_EASEINQUAD"] = 1] = "EF_EASEINQUAD";
  EasingFunction3[EasingFunction3["EF_EASEOUTQUAD"] = 2] = "EF_EASEOUTQUAD";
  EasingFunction3[EasingFunction3["EF_EASEQUAD"] = 3] = "EF_EASEQUAD";
  EasingFunction3[EasingFunction3["EF_EASEINSINE"] = 4] = "EF_EASEINSINE";
  EasingFunction3[EasingFunction3["EF_EASEOUTSINE"] = 5] = "EF_EASEOUTSINE";
  EasingFunction3[EasingFunction3["EF_EASESINE"] = 6] = "EF_EASESINE";
  EasingFunction3[EasingFunction3["EF_EASEINEXPO"] = 7] = "EF_EASEINEXPO";
  EasingFunction3[EasingFunction3["EF_EASEOUTEXPO"] = 8] = "EF_EASEOUTEXPO";
  EasingFunction3[EasingFunction3["EF_EASEEXPO"] = 9] = "EF_EASEEXPO";
  EasingFunction3[EasingFunction3["EF_EASEINELASTIC"] = 10] = "EF_EASEINELASTIC";
  EasingFunction3[EasingFunction3["EF_EASEOUTELASTIC"] = 11] = "EF_EASEOUTELASTIC";
  EasingFunction3[EasingFunction3["EF_EASEELASTIC"] = 12] = "EF_EASEELASTIC";
  EasingFunction3[EasingFunction3["EF_EASEINBOUNCE"] = 13] = "EF_EASEINBOUNCE";
  EasingFunction3[EasingFunction3["EF_EASEOUTBOUNCE"] = 14] = "EF_EASEOUTBOUNCE";
  EasingFunction3[EasingFunction3["EF_EASEBOUNCE"] = 15] = "EF_EASEBOUNCE";
  EasingFunction3[EasingFunction3["EF_EASEINCUBIC"] = 16] = "EF_EASEINCUBIC";
  EasingFunction3[EasingFunction3["EF_EASEOUTCUBIC"] = 17] = "EF_EASEOUTCUBIC";
  EasingFunction3[EasingFunction3["EF_EASECUBIC"] = 18] = "EF_EASECUBIC";
  EasingFunction3[EasingFunction3["EF_EASEINQUART"] = 19] = "EF_EASEINQUART";
  EasingFunction3[EasingFunction3["EF_EASEOUTQUART"] = 20] = "EF_EASEOUTQUART";
  EasingFunction3[EasingFunction3["EF_EASEQUART"] = 21] = "EF_EASEQUART";
  EasingFunction3[EasingFunction3["EF_EASEINQUINT"] = 22] = "EF_EASEINQUINT";
  EasingFunction3[EasingFunction3["EF_EASEOUTQUINT"] = 23] = "EF_EASEOUTQUINT";
  EasingFunction3[EasingFunction3["EF_EASEQUINT"] = 24] = "EF_EASEQUINT";
  EasingFunction3[EasingFunction3["EF_EASEINCIRC"] = 25] = "EF_EASEINCIRC";
  EasingFunction3[EasingFunction3["EF_EASEOUTCIRC"] = 26] = "EF_EASEOUTCIRC";
  EasingFunction3[EasingFunction3["EF_EASECIRC"] = 27] = "EF_EASECIRC";
  EasingFunction3[EasingFunction3["EF_EASEINBACK"] = 28] = "EF_EASEINBACK";
  EasingFunction3[EasingFunction3["EF_EASEOUTBACK"] = 29] = "EF_EASEOUTBACK";
  EasingFunction3[EasingFunction3["EF_EASEBACK"] = 30] = "EF_EASEBACK";
})(EasingFunction2 || (EasingFunction2 = {}));
function createBasePBTween() {
  return { duration: 0, easingFunction: 0, mode: void 0, playing: void 0, currentTime: void 0 };
}
var PBTween;
(function(PBTween2) {
  function encode(message, writer = import_minimal60.default.Writer.create()) {
    if (message.duration !== 0) {
      writer.uint32(13).float(message.duration);
    }
    if (message.easingFunction !== 0) {
      writer.uint32(16).int32(message.easingFunction);
    }
    switch (message.mode?.$case) {
      case "move":
        Move.encode(message.mode.move, writer.uint32(26).fork()).ldelim();
        break;
      case "rotate":
        Rotate.encode(message.mode.rotate, writer.uint32(34).fork()).ldelim();
        break;
      case "scale":
        Scale.encode(message.mode.scale, writer.uint32(42).fork()).ldelim();
        break;
      case "textureMove":
        TextureMove.encode(message.mode.textureMove, writer.uint32(66).fork()).ldelim();
        break;
      case "rotateContinuous":
        RotateContinuous.encode(message.mode.rotateContinuous, writer.uint32(74).fork()).ldelim();
        break;
      case "moveContinuous":
        MoveContinuous.encode(message.mode.moveContinuous, writer.uint32(82).fork()).ldelim();
        break;
      case "textureMoveContinuous":
        TextureMoveContinuous.encode(message.mode.textureMoveContinuous, writer.uint32(90).fork()).ldelim();
        break;
      case "moveRotateScale":
        MoveRotateScale.encode(message.mode.moveRotateScale, writer.uint32(98).fork()).ldelim();
        break;
    }
    if (message.playing !== void 0) {
      writer.uint32(48).bool(message.playing);
    }
    if (message.currentTime !== void 0) {
      writer.uint32(61).float(message.currentTime);
    }
    return writer;
  }
  PBTween2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal60.default.Reader ? input : import_minimal60.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBTween();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.duration = reader.float();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.easingFunction = reader.int32();
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.mode = { $case: "move", move: Move.decode(reader, reader.uint32()) };
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.mode = { $case: "rotate", rotate: Rotate.decode(reader, reader.uint32()) };
          continue;
        case 5:
          if (tag !== 42) {
            break;
          }
          message.mode = { $case: "scale", scale: Scale.decode(reader, reader.uint32()) };
          continue;
        case 8:
          if (tag !== 66) {
            break;
          }
          message.mode = { $case: "textureMove", textureMove: TextureMove.decode(reader, reader.uint32()) };
          continue;
        case 9:
          if (tag !== 74) {
            break;
          }
          message.mode = {
            $case: "rotateContinuous",
            rotateContinuous: RotateContinuous.decode(reader, reader.uint32())
          };
          continue;
        case 10:
          if (tag !== 82) {
            break;
          }
          message.mode = { $case: "moveContinuous", moveContinuous: MoveContinuous.decode(reader, reader.uint32()) };
          continue;
        case 11:
          if (tag !== 90) {
            break;
          }
          message.mode = {
            $case: "textureMoveContinuous",
            textureMoveContinuous: TextureMoveContinuous.decode(reader, reader.uint32())
          };
          continue;
        case 12:
          if (tag !== 98) {
            break;
          }
          message.mode = { $case: "moveRotateScale", moveRotateScale: MoveRotateScale.decode(reader, reader.uint32()) };
          continue;
        case 6:
          if (tag !== 48) {
            break;
          }
          message.playing = reader.bool();
          continue;
        case 7:
          if (tag !== 61) {
            break;
          }
          message.currentTime = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBTween2.decode = decode;
})(PBTween || (PBTween = {}));
function createBaseMove() {
  return { start: void 0, end: void 0, faceDirection: void 0 };
}
var Move;
(function(Move2) {
  function encode(message, writer = import_minimal60.default.Writer.create()) {
    if (message.start !== void 0) {
      Vector32.encode(message.start, writer.uint32(10).fork()).ldelim();
    }
    if (message.end !== void 0) {
      Vector32.encode(message.end, writer.uint32(18).fork()).ldelim();
    }
    if (message.faceDirection !== void 0) {
      writer.uint32(24).bool(message.faceDirection);
    }
    return writer;
  }
  Move2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal60.default.Reader ? input : import_minimal60.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseMove();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.start = Vector32.decode(reader, reader.uint32());
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.end = Vector32.decode(reader, reader.uint32());
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.faceDirection = reader.bool();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  Move2.decode = decode;
})(Move || (Move = {}));
function createBaseRotate() {
  return { start: void 0, end: void 0 };
}
var Rotate;
(function(Rotate2) {
  function encode(message, writer = import_minimal60.default.Writer.create()) {
    if (message.start !== void 0) {
      Quaternion2.encode(message.start, writer.uint32(10).fork()).ldelim();
    }
    if (message.end !== void 0) {
      Quaternion2.encode(message.end, writer.uint32(18).fork()).ldelim();
    }
    return writer;
  }
  Rotate2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal60.default.Reader ? input : import_minimal60.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseRotate();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.start = Quaternion2.decode(reader, reader.uint32());
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.end = Quaternion2.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  Rotate2.decode = decode;
})(Rotate || (Rotate = {}));
function createBaseScale() {
  return { start: void 0, end: void 0 };
}
var Scale;
(function(Scale2) {
  function encode(message, writer = import_minimal60.default.Writer.create()) {
    if (message.start !== void 0) {
      Vector32.encode(message.start, writer.uint32(10).fork()).ldelim();
    }
    if (message.end !== void 0) {
      Vector32.encode(message.end, writer.uint32(18).fork()).ldelim();
    }
    return writer;
  }
  Scale2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal60.default.Reader ? input : import_minimal60.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseScale();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.start = Vector32.decode(reader, reader.uint32());
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.end = Vector32.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  Scale2.decode = decode;
})(Scale || (Scale = {}));
function createBaseMoveRotateScale() {
  return {
    positionStart: void 0,
    positionEnd: void 0,
    rotationStart: void 0,
    rotationEnd: void 0,
    scaleStart: void 0,
    scaleEnd: void 0
  };
}
var MoveRotateScale;
(function(MoveRotateScale2) {
  function encode(message, writer = import_minimal60.default.Writer.create()) {
    if (message.positionStart !== void 0) {
      Vector32.encode(message.positionStart, writer.uint32(10).fork()).ldelim();
    }
    if (message.positionEnd !== void 0) {
      Vector32.encode(message.positionEnd, writer.uint32(18).fork()).ldelim();
    }
    if (message.rotationStart !== void 0) {
      Quaternion2.encode(message.rotationStart, writer.uint32(26).fork()).ldelim();
    }
    if (message.rotationEnd !== void 0) {
      Quaternion2.encode(message.rotationEnd, writer.uint32(34).fork()).ldelim();
    }
    if (message.scaleStart !== void 0) {
      Vector32.encode(message.scaleStart, writer.uint32(42).fork()).ldelim();
    }
    if (message.scaleEnd !== void 0) {
      Vector32.encode(message.scaleEnd, writer.uint32(50).fork()).ldelim();
    }
    return writer;
  }
  MoveRotateScale2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal60.default.Reader ? input : import_minimal60.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseMoveRotateScale();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.positionStart = Vector32.decode(reader, reader.uint32());
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.positionEnd = Vector32.decode(reader, reader.uint32());
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.rotationStart = Quaternion2.decode(reader, reader.uint32());
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.rotationEnd = Quaternion2.decode(reader, reader.uint32());
          continue;
        case 5:
          if (tag !== 42) {
            break;
          }
          message.scaleStart = Vector32.decode(reader, reader.uint32());
          continue;
        case 6:
          if (tag !== 50) {
            break;
          }
          message.scaleEnd = Vector32.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  MoveRotateScale2.decode = decode;
})(MoveRotateScale || (MoveRotateScale = {}));
function createBaseTextureMove() {
  return { start: void 0, end: void 0, movementType: void 0 };
}
var TextureMove;
(function(TextureMove2) {
  function encode(message, writer = import_minimal60.default.Writer.create()) {
    if (message.start !== void 0) {
      Vector22.encode(message.start, writer.uint32(10).fork()).ldelim();
    }
    if (message.end !== void 0) {
      Vector22.encode(message.end, writer.uint32(18).fork()).ldelim();
    }
    if (message.movementType !== void 0) {
      writer.uint32(24).int32(message.movementType);
    }
    return writer;
  }
  TextureMove2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal60.default.Reader ? input : import_minimal60.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseTextureMove();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.start = Vector22.decode(reader, reader.uint32());
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.end = Vector22.decode(reader, reader.uint32());
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.movementType = reader.int32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  TextureMove2.decode = decode;
})(TextureMove || (TextureMove = {}));
function createBaseRotateContinuous() {
  return { direction: void 0, speed: 0 };
}
var RotateContinuous;
(function(RotateContinuous2) {
  function encode(message, writer = import_minimal60.default.Writer.create()) {
    if (message.direction !== void 0) {
      Quaternion2.encode(message.direction, writer.uint32(10).fork()).ldelim();
    }
    if (message.speed !== 0) {
      writer.uint32(21).float(message.speed);
    }
    return writer;
  }
  RotateContinuous2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal60.default.Reader ? input : import_minimal60.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseRotateContinuous();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.direction = Quaternion2.decode(reader, reader.uint32());
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.speed = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  RotateContinuous2.decode = decode;
})(RotateContinuous || (RotateContinuous = {}));
function createBaseMoveContinuous() {
  return { direction: void 0, speed: 0 };
}
var MoveContinuous;
(function(MoveContinuous2) {
  function encode(message, writer = import_minimal60.default.Writer.create()) {
    if (message.direction !== void 0) {
      Vector32.encode(message.direction, writer.uint32(10).fork()).ldelim();
    }
    if (message.speed !== 0) {
      writer.uint32(21).float(message.speed);
    }
    return writer;
  }
  MoveContinuous2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal60.default.Reader ? input : import_minimal60.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseMoveContinuous();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.direction = Vector32.decode(reader, reader.uint32());
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.speed = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  MoveContinuous2.decode = decode;
})(MoveContinuous || (MoveContinuous = {}));
function createBaseTextureMoveContinuous() {
  return { direction: void 0, speed: 0, movementType: void 0 };
}
var TextureMoveContinuous;
(function(TextureMoveContinuous2) {
  function encode(message, writer = import_minimal60.default.Writer.create()) {
    if (message.direction !== void 0) {
      Vector22.encode(message.direction, writer.uint32(10).fork()).ldelim();
    }
    if (message.speed !== 0) {
      writer.uint32(21).float(message.speed);
    }
    if (message.movementType !== void 0) {
      writer.uint32(24).int32(message.movementType);
    }
    return writer;
  }
  TextureMoveContinuous2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal60.default.Reader ? input : import_minimal60.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseTextureMoveContinuous();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.direction = Vector22.decode(reader, reader.uint32());
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.speed = reader.float();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.movementType = reader.int32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  TextureMoveContinuous2.decode = decode;
})(TextureMoveContinuous || (TextureMoveContinuous = {}));

// node_modules/@dcl/ecs/dist/components/generated/Tween.gen.js
var TweenSchema = {
  COMPONENT_ID: 1102,
  serialize(value, builder) {
    const writer = PBTween.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBTween.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBTween.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBTween"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/tween_sequence.gen.js
var import_minimal61 = __toESM(require_minimal2());
var TweenLoop2;
(function(TweenLoop3) {
  TweenLoop3[TweenLoop3["TL_RESTART"] = 0] = "TL_RESTART";
  TweenLoop3[TweenLoop3["TL_YOYO"] = 1] = "TL_YOYO";
})(TweenLoop2 || (TweenLoop2 = {}));
function createBasePBTweenSequence() {
  return { sequence: [], loop: void 0 };
}
var PBTweenSequence;
(function(PBTweenSequence2) {
  function encode(message, writer = import_minimal61.default.Writer.create()) {
    for (const v of message.sequence) {
      PBTween.encode(v, writer.uint32(10).fork()).ldelim();
    }
    if (message.loop !== void 0) {
      writer.uint32(16).int32(message.loop);
    }
    return writer;
  }
  PBTweenSequence2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal61.default.Reader ? input : import_minimal61.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBTweenSequence();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.sequence.push(PBTween.decode(reader, reader.uint32()));
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.loop = reader.int32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBTweenSequence2.decode = decode;
})(PBTweenSequence || (PBTweenSequence = {}));

// node_modules/@dcl/ecs/dist/components/generated/TweenSequence.gen.js
var TweenSequenceSchema = {
  COMPONENT_ID: 1104,
  serialize(value, builder) {
    const writer = PBTweenSequence.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBTweenSequence.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBTweenSequence.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBTweenSequence"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/tween_state.gen.js
var import_minimal62 = __toESM(require_minimal2());
var TweenStateStatus;
(function(TweenStateStatus2) {
  TweenStateStatus2[TweenStateStatus2["TS_ACTIVE"] = 0] = "TS_ACTIVE";
  TweenStateStatus2[TweenStateStatus2["TS_COMPLETED"] = 1] = "TS_COMPLETED";
  TweenStateStatus2[TweenStateStatus2["TS_PAUSED"] = 2] = "TS_PAUSED";
})(TweenStateStatus || (TweenStateStatus = {}));
function createBasePBTweenState() {
  return { state: 0, currentTime: 0 };
}
var PBTweenState;
(function(PBTweenState2) {
  function encode(message, writer = import_minimal62.default.Writer.create()) {
    if (message.state !== 0) {
      writer.uint32(8).int32(message.state);
    }
    if (message.currentTime !== 0) {
      writer.uint32(21).float(message.currentTime);
    }
    return writer;
  }
  PBTweenState2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal62.default.Reader ? input : import_minimal62.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBTweenState();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.state = reader.int32();
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.currentTime = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBTweenState2.decode = decode;
})(PBTweenState || (PBTweenState = {}));

// node_modules/@dcl/ecs/dist/components/generated/TweenState.gen.js
var TweenStateSchema = {
  COMPONENT_ID: 1103,
  serialize(value, builder) {
    const writer = PBTweenState.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBTweenState.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBTweenState.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBTweenState"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/ui_background.gen.js
var import_minimal64 = __toESM(require_minimal2());

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/common/border_rect.gen.js
var import_minimal63 = __toESM(require_minimal2());
function createBaseBorderRect() {
  return { top: 0, left: 0, right: 0, bottom: 0 };
}
var BorderRect;
(function(BorderRect2) {
  function encode(message, writer = import_minimal63.default.Writer.create()) {
    if (message.top !== 0) {
      writer.uint32(13).float(message.top);
    }
    if (message.left !== 0) {
      writer.uint32(21).float(message.left);
    }
    if (message.right !== 0) {
      writer.uint32(29).float(message.right);
    }
    if (message.bottom !== 0) {
      writer.uint32(37).float(message.bottom);
    }
    return writer;
  }
  BorderRect2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal63.default.Reader ? input : import_minimal63.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseBorderRect();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.top = reader.float();
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.left = reader.float();
          continue;
        case 3:
          if (tag !== 29) {
            break;
          }
          message.right = reader.float();
          continue;
        case 4:
          if (tag !== 37) {
            break;
          }
          message.bottom = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  BorderRect2.decode = decode;
})(BorderRect || (BorderRect = {}));
function createBaseRect() {
  return { x: 0, y: 0, width: 0, height: 0 };
}
var Rect;
(function(Rect2) {
  function encode(message, writer = import_minimal63.default.Writer.create()) {
    if (message.x !== 0) {
      writer.uint32(13).float(message.x);
    }
    if (message.y !== 0) {
      writer.uint32(21).float(message.y);
    }
    if (message.width !== 0) {
      writer.uint32(29).float(message.width);
    }
    if (message.height !== 0) {
      writer.uint32(37).float(message.height);
    }
    return writer;
  }
  Rect2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal63.default.Reader ? input : import_minimal63.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseRect();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.x = reader.float();
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.y = reader.float();
          continue;
        case 3:
          if (tag !== 29) {
            break;
          }
          message.width = reader.float();
          continue;
        case 4:
          if (tag !== 37) {
            break;
          }
          message.height = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  Rect2.decode = decode;
})(Rect || (Rect = {}));

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/ui_background.gen.js
var BackgroundTextureMode;
(function(BackgroundTextureMode2) {
  BackgroundTextureMode2[BackgroundTextureMode2["NINE_SLICES"] = 0] = "NINE_SLICES";
  BackgroundTextureMode2[BackgroundTextureMode2["CENTER"] = 1] = "CENTER";
  BackgroundTextureMode2[BackgroundTextureMode2["STRETCH"] = 2] = "STRETCH";
})(BackgroundTextureMode || (BackgroundTextureMode = {}));
function createBasePBUiBackground() {
  return { color: void 0, texture: void 0, textureMode: 0, textureSlices: void 0, uvs: [] };
}
var PBUiBackground;
(function(PBUiBackground2) {
  function encode(message, writer = import_minimal64.default.Writer.create()) {
    if (message.color !== void 0) {
      Color42.encode(message.color, writer.uint32(10).fork()).ldelim();
    }
    if (message.texture !== void 0) {
      TextureUnion.encode(message.texture, writer.uint32(18).fork()).ldelim();
    }
    if (message.textureMode !== 0) {
      writer.uint32(24).int32(message.textureMode);
    }
    if (message.textureSlices !== void 0) {
      BorderRect.encode(message.textureSlices, writer.uint32(34).fork()).ldelim();
    }
    writer.uint32(42).fork();
    for (const v of message.uvs) {
      writer.float(v);
    }
    writer.ldelim();
    return writer;
  }
  PBUiBackground2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal64.default.Reader ? input : import_minimal64.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBUiBackground();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.color = Color42.decode(reader, reader.uint32());
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.texture = TextureUnion.decode(reader, reader.uint32());
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.textureMode = reader.int32();
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.textureSlices = BorderRect.decode(reader, reader.uint32());
          continue;
        case 5:
          if (tag === 45) {
            message.uvs.push(reader.float());
            continue;
          }
          if (tag === 42) {
            const end2 = reader.uint32() + reader.pos;
            while (reader.pos < end2) {
              message.uvs.push(reader.float());
            }
            continue;
          }
          break;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBUiBackground2.decode = decode;
})(PBUiBackground || (PBUiBackground = {}));

// node_modules/@dcl/ecs/dist/components/generated/UiBackground.gen.js
var UiBackgroundSchema = {
  COMPONENT_ID: 1053,
  serialize(value, builder) {
    const writer = PBUiBackground.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBUiBackground.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBUiBackground.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBUiBackground"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/ui_canvas_information.gen.js
var import_minimal65 = __toESM(require_minimal2());
function createBasePBUiCanvasInformation() {
  return { devicePixelRatio: 0, width: 0, height: 0, interactableArea: void 0, screenInsetArea: void 0 };
}
var PBUiCanvasInformation;
(function(PBUiCanvasInformation2) {
  function encode(message, writer = import_minimal65.default.Writer.create()) {
    if (message.devicePixelRatio !== 0) {
      writer.uint32(13).float(message.devicePixelRatio);
    }
    if (message.width !== 0) {
      writer.uint32(16).int32(message.width);
    }
    if (message.height !== 0) {
      writer.uint32(24).int32(message.height);
    }
    if (message.interactableArea !== void 0) {
      BorderRect.encode(message.interactableArea, writer.uint32(34).fork()).ldelim();
    }
    if (message.screenInsetArea !== void 0) {
      BorderRect.encode(message.screenInsetArea, writer.uint32(42).fork()).ldelim();
    }
    return writer;
  }
  PBUiCanvasInformation2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal65.default.Reader ? input : import_minimal65.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBUiCanvasInformation();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.devicePixelRatio = reader.float();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.width = reader.int32();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.height = reader.int32();
          continue;
        case 4:
          if (tag !== 34) {
            break;
          }
          message.interactableArea = BorderRect.decode(reader, reader.uint32());
          continue;
        case 5:
          if (tag !== 42) {
            break;
          }
          message.screenInsetArea = BorderRect.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBUiCanvasInformation2.decode = decode;
})(PBUiCanvasInformation || (PBUiCanvasInformation = {}));

// node_modules/@dcl/ecs/dist/components/generated/UiCanvasInformation.gen.js
var UiCanvasInformationSchema = {
  COMPONENT_ID: 1054,
  serialize(value, builder) {
    const writer = PBUiCanvasInformation.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBUiCanvasInformation.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBUiCanvasInformation.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBUiCanvasInformation"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/ui_dropdown.gen.js
var import_minimal66 = __toESM(require_minimal2());
function createBasePBUiDropdown() {
  return {
    acceptEmpty: false,
    emptyLabel: void 0,
    options: [],
    selectedIndex: void 0,
    disabled: false,
    color: void 0,
    textAlign: void 0,
    font: void 0,
    fontSize: void 0,
    fontSrc: void 0
  };
}
var PBUiDropdown;
(function(PBUiDropdown2) {
  function encode(message, writer = import_minimal66.default.Writer.create()) {
    if (message.acceptEmpty === true) {
      writer.uint32(8).bool(message.acceptEmpty);
    }
    if (message.emptyLabel !== void 0) {
      writer.uint32(18).string(message.emptyLabel);
    }
    for (const v of message.options) {
      writer.uint32(26).string(v);
    }
    if (message.selectedIndex !== void 0) {
      writer.uint32(32).int32(message.selectedIndex);
    }
    if (message.disabled === true) {
      writer.uint32(40).bool(message.disabled);
    }
    if (message.color !== void 0) {
      Color42.encode(message.color, writer.uint32(50).fork()).ldelim();
    }
    if (message.textAlign !== void 0) {
      writer.uint32(80).int32(message.textAlign);
    }
    if (message.font !== void 0) {
      writer.uint32(88).int32(message.font);
    }
    if (message.fontSize !== void 0) {
      writer.uint32(96).int32(message.fontSize);
    }
    if (message.fontSrc !== void 0) {
      writer.uint32(106).string(message.fontSrc);
    }
    return writer;
  }
  PBUiDropdown2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal66.default.Reader ? input : import_minimal66.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBUiDropdown();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.acceptEmpty = reader.bool();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.emptyLabel = reader.string();
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.options.push(reader.string());
          continue;
        case 4:
          if (tag !== 32) {
            break;
          }
          message.selectedIndex = reader.int32();
          continue;
        case 5:
          if (tag !== 40) {
            break;
          }
          message.disabled = reader.bool();
          continue;
        case 6:
          if (tag !== 50) {
            break;
          }
          message.color = Color42.decode(reader, reader.uint32());
          continue;
        case 10:
          if (tag !== 80) {
            break;
          }
          message.textAlign = reader.int32();
          continue;
        case 11:
          if (tag !== 88) {
            break;
          }
          message.font = reader.int32();
          continue;
        case 12:
          if (tag !== 96) {
            break;
          }
          message.fontSize = reader.int32();
          continue;
        case 13:
          if (tag !== 106) {
            break;
          }
          message.fontSrc = reader.string();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBUiDropdown2.decode = decode;
})(PBUiDropdown || (PBUiDropdown = {}));

// node_modules/@dcl/ecs/dist/components/generated/UiDropdown.gen.js
var UiDropdownSchema = {
  COMPONENT_ID: 1094,
  serialize(value, builder) {
    const writer = PBUiDropdown.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBUiDropdown.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBUiDropdown.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBUiDropdown"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/ui_dropdown_result.gen.js
var import_minimal67 = __toESM(require_minimal2());
function createBasePBUiDropdownResult() {
  return { value: 0 };
}
var PBUiDropdownResult;
(function(PBUiDropdownResult2) {
  function encode(message, writer = import_minimal67.default.Writer.create()) {
    if (message.value !== 0) {
      writer.uint32(8).int32(message.value);
    }
    return writer;
  }
  PBUiDropdownResult2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal67.default.Reader ? input : import_minimal67.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBUiDropdownResult();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.value = reader.int32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBUiDropdownResult2.decode = decode;
})(PBUiDropdownResult || (PBUiDropdownResult = {}));

// node_modules/@dcl/ecs/dist/components/generated/UiDropdownResult.gen.js
var UiDropdownResultSchema = {
  COMPONENT_ID: 1096,
  serialize(value, builder) {
    const writer = PBUiDropdownResult.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBUiDropdownResult.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBUiDropdownResult.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBUiDropdownResult"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/ui_input.gen.js
var import_minimal68 = __toESM(require_minimal2());
function createBasePBUiInput() {
  return {
    placeholder: "",
    color: void 0,
    placeholderColor: void 0,
    disabled: false,
    textAlign: void 0,
    font: void 0,
    fontSize: void 0,
    value: void 0,
    multiLine: void 0,
    clearOnSubmit: void 0,
    fontSrc: void 0
  };
}
var PBUiInput;
(function(PBUiInput2) {
  function encode(message, writer = import_minimal68.default.Writer.create()) {
    if (message.placeholder !== "") {
      writer.uint32(10).string(message.placeholder);
    }
    if (message.color !== void 0) {
      Color42.encode(message.color, writer.uint32(18).fork()).ldelim();
    }
    if (message.placeholderColor !== void 0) {
      Color42.encode(message.placeholderColor, writer.uint32(26).fork()).ldelim();
    }
    if (message.disabled === true) {
      writer.uint32(32).bool(message.disabled);
    }
    if (message.textAlign !== void 0) {
      writer.uint32(80).int32(message.textAlign);
    }
    if (message.font !== void 0) {
      writer.uint32(88).int32(message.font);
    }
    if (message.fontSize !== void 0) {
      writer.uint32(96).int32(message.fontSize);
    }
    if (message.value !== void 0) {
      writer.uint32(106).string(message.value);
    }
    if (message.multiLine !== void 0) {
      writer.uint32(112).bool(message.multiLine);
    }
    if (message.clearOnSubmit !== void 0) {
      writer.uint32(120).bool(message.clearOnSubmit);
    }
    if (message.fontSrc !== void 0) {
      writer.uint32(130).string(message.fontSrc);
    }
    return writer;
  }
  PBUiInput2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal68.default.Reader ? input : import_minimal68.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBUiInput();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.placeholder = reader.string();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.color = Color42.decode(reader, reader.uint32());
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.placeholderColor = Color42.decode(reader, reader.uint32());
          continue;
        case 4:
          if (tag !== 32) {
            break;
          }
          message.disabled = reader.bool();
          continue;
        case 10:
          if (tag !== 80) {
            break;
          }
          message.textAlign = reader.int32();
          continue;
        case 11:
          if (tag !== 88) {
            break;
          }
          message.font = reader.int32();
          continue;
        case 12:
          if (tag !== 96) {
            break;
          }
          message.fontSize = reader.int32();
          continue;
        case 13:
          if (tag !== 106) {
            break;
          }
          message.value = reader.string();
          continue;
        case 14:
          if (tag !== 112) {
            break;
          }
          message.multiLine = reader.bool();
          continue;
        case 15:
          if (tag !== 120) {
            break;
          }
          message.clearOnSubmit = reader.bool();
          continue;
        case 16:
          if (tag !== 130) {
            break;
          }
          message.fontSrc = reader.string();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBUiInput2.decode = decode;
})(PBUiInput || (PBUiInput = {}));

// node_modules/@dcl/ecs/dist/components/generated/UiInput.gen.js
var UiInputSchema = {
  COMPONENT_ID: 1093,
  serialize(value, builder) {
    const writer = PBUiInput.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBUiInput.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBUiInput.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBUiInput"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/ui_input_binding.gen.js
var import_minimal69 = __toESM(require_minimal2());
function createBasePBUiInputBinding() {
  return { actions: [] };
}
var PBUiInputBinding;
(function(PBUiInputBinding2) {
  function encode(message, writer = import_minimal69.default.Writer.create()) {
    writer.uint32(10).fork();
    for (const v of message.actions) {
      writer.int32(v);
    }
    writer.ldelim();
    return writer;
  }
  PBUiInputBinding2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal69.default.Reader ? input : import_minimal69.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBUiInputBinding();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag === 8) {
            message.actions.push(reader.int32());
            continue;
          }
          if (tag === 10) {
            const end2 = reader.uint32() + reader.pos;
            while (reader.pos < end2) {
              message.actions.push(reader.int32());
            }
            continue;
          }
          break;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBUiInputBinding2.decode = decode;
})(PBUiInputBinding || (PBUiInputBinding = {}));

// node_modules/@dcl/ecs/dist/components/generated/UiInputBinding.gen.js
var UiInputBindingSchema = {
  COMPONENT_ID: 1219,
  serialize(value, builder) {
    const writer = PBUiInputBinding.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBUiInputBinding.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBUiInputBinding.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBUiInputBinding"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/ui_input_result.gen.js
var import_minimal70 = __toESM(require_minimal2());
function createBasePBUiInputResult() {
  return { value: "", isSubmit: void 0 };
}
var PBUiInputResult;
(function(PBUiInputResult2) {
  function encode(message, writer = import_minimal70.default.Writer.create()) {
    if (message.value !== "") {
      writer.uint32(10).string(message.value);
    }
    if (message.isSubmit !== void 0) {
      writer.uint32(16).bool(message.isSubmit);
    }
    return writer;
  }
  PBUiInputResult2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal70.default.Reader ? input : import_minimal70.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBUiInputResult();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.value = reader.string();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.isSubmit = reader.bool();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBUiInputResult2.decode = decode;
})(PBUiInputResult || (PBUiInputResult = {}));

// node_modules/@dcl/ecs/dist/components/generated/UiInputResult.gen.js
var UiInputResultSchema = {
  COMPONENT_ID: 1095,
  serialize(value, builder) {
    const writer = PBUiInputResult.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBUiInputResult.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBUiInputResult.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBUiInputResult"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/ui_text.gen.js
var import_minimal71 = __toESM(require_minimal2());
var TextWrap;
(function(TextWrap2) {
  TextWrap2[TextWrap2["TW_WRAP"] = 0] = "TW_WRAP";
  TextWrap2[TextWrap2["TW_NO_WRAP"] = 1] = "TW_NO_WRAP";
})(TextWrap || (TextWrap = {}));
function createBasePBUiText() {
  return {
    value: "",
    color: void 0,
    textAlign: void 0,
    font: void 0,
    fontSize: void 0,
    textWrap: void 0,
    outlineWidth: void 0,
    outlineColor: void 0,
    fontSrc: void 0
  };
}
var PBUiText;
(function(PBUiText2) {
  function encode(message, writer = import_minimal71.default.Writer.create()) {
    if (message.value !== "") {
      writer.uint32(10).string(message.value);
    }
    if (message.color !== void 0) {
      Color42.encode(message.color, writer.uint32(18).fork()).ldelim();
    }
    if (message.textAlign !== void 0) {
      writer.uint32(24).int32(message.textAlign);
    }
    if (message.font !== void 0) {
      writer.uint32(32).int32(message.font);
    }
    if (message.fontSize !== void 0) {
      writer.uint32(40).int32(message.fontSize);
    }
    if (message.textWrap !== void 0) {
      writer.uint32(48).int32(message.textWrap);
    }
    if (message.outlineWidth !== void 0) {
      writer.uint32(61).float(message.outlineWidth);
    }
    if (message.outlineColor !== void 0) {
      Color42.encode(message.outlineColor, writer.uint32(66).fork()).ldelim();
    }
    if (message.fontSrc !== void 0) {
      writer.uint32(74).string(message.fontSrc);
    }
    return writer;
  }
  PBUiText2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal71.default.Reader ? input : import_minimal71.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBUiText();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.value = reader.string();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.color = Color42.decode(reader, reader.uint32());
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.textAlign = reader.int32();
          continue;
        case 4:
          if (tag !== 32) {
            break;
          }
          message.font = reader.int32();
          continue;
        case 5:
          if (tag !== 40) {
            break;
          }
          message.fontSize = reader.int32();
          continue;
        case 6:
          if (tag !== 48) {
            break;
          }
          message.textWrap = reader.int32();
          continue;
        case 7:
          if (tag !== 61) {
            break;
          }
          message.outlineWidth = reader.float();
          continue;
        case 8:
          if (tag !== 66) {
            break;
          }
          message.outlineColor = Color42.decode(reader, reader.uint32());
          continue;
        case 9:
          if (tag !== 74) {
            break;
          }
          message.fontSrc = reader.string();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBUiText2.decode = decode;
})(PBUiText || (PBUiText = {}));

// node_modules/@dcl/ecs/dist/components/generated/UiText.gen.js
var UiTextSchema = {
  COMPONENT_ID: 1052,
  serialize(value, builder) {
    const writer = PBUiText.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBUiText.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBUiText.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBUiText"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/ui_transform.gen.js
var import_minimal72 = __toESM(require_minimal2());
var YGPositionType;
(function(YGPositionType2) {
  YGPositionType2[YGPositionType2["YGPT_RELATIVE"] = 0] = "YGPT_RELATIVE";
  YGPositionType2[YGPositionType2["YGPT_ABSOLUTE"] = 1] = "YGPT_ABSOLUTE";
})(YGPositionType || (YGPositionType = {}));
var YGAlign;
(function(YGAlign2) {
  YGAlign2[YGAlign2["YGA_AUTO"] = 0] = "YGA_AUTO";
  YGAlign2[YGAlign2["YGA_FLEX_START"] = 1] = "YGA_FLEX_START";
  YGAlign2[YGAlign2["YGA_CENTER"] = 2] = "YGA_CENTER";
  YGAlign2[YGAlign2["YGA_FLEX_END"] = 3] = "YGA_FLEX_END";
  YGAlign2[YGAlign2["YGA_STRETCH"] = 4] = "YGA_STRETCH";
  YGAlign2[YGAlign2["YGA_BASELINE"] = 5] = "YGA_BASELINE";
  YGAlign2[YGAlign2["YGA_SPACE_BETWEEN"] = 6] = "YGA_SPACE_BETWEEN";
  YGAlign2[YGAlign2["YGA_SPACE_AROUND"] = 7] = "YGA_SPACE_AROUND";
})(YGAlign || (YGAlign = {}));
var YGUnit;
(function(YGUnit2) {
  YGUnit2[YGUnit2["YGU_UNDEFINED"] = 0] = "YGU_UNDEFINED";
  YGUnit2[YGUnit2["YGU_POINT"] = 1] = "YGU_POINT";
  YGUnit2[YGUnit2["YGU_PERCENT"] = 2] = "YGU_PERCENT";
  YGUnit2[YGUnit2["YGU_AUTO"] = 3] = "YGU_AUTO";
})(YGUnit || (YGUnit = {}));
var YGFlexDirection;
(function(YGFlexDirection2) {
  YGFlexDirection2[YGFlexDirection2["YGFD_ROW"] = 0] = "YGFD_ROW";
  YGFlexDirection2[YGFlexDirection2["YGFD_COLUMN"] = 1] = "YGFD_COLUMN";
  YGFlexDirection2[YGFlexDirection2["YGFD_COLUMN_REVERSE"] = 2] = "YGFD_COLUMN_REVERSE";
  YGFlexDirection2[YGFlexDirection2["YGFD_ROW_REVERSE"] = 3] = "YGFD_ROW_REVERSE";
})(YGFlexDirection || (YGFlexDirection = {}));
var YGWrap;
(function(YGWrap2) {
  YGWrap2[YGWrap2["YGW_NO_WRAP"] = 0] = "YGW_NO_WRAP";
  YGWrap2[YGWrap2["YGW_WRAP"] = 1] = "YGW_WRAP";
  YGWrap2[YGWrap2["YGW_WRAP_REVERSE"] = 2] = "YGW_WRAP_REVERSE";
})(YGWrap || (YGWrap = {}));
var YGJustify;
(function(YGJustify2) {
  YGJustify2[YGJustify2["YGJ_FLEX_START"] = 0] = "YGJ_FLEX_START";
  YGJustify2[YGJustify2["YGJ_CENTER"] = 1] = "YGJ_CENTER";
  YGJustify2[YGJustify2["YGJ_FLEX_END"] = 2] = "YGJ_FLEX_END";
  YGJustify2[YGJustify2["YGJ_SPACE_BETWEEN"] = 3] = "YGJ_SPACE_BETWEEN";
  YGJustify2[YGJustify2["YGJ_SPACE_AROUND"] = 4] = "YGJ_SPACE_AROUND";
  YGJustify2[YGJustify2["YGJ_SPACE_EVENLY"] = 5] = "YGJ_SPACE_EVENLY";
})(YGJustify || (YGJustify = {}));
var YGOverflow;
(function(YGOverflow2) {
  YGOverflow2[YGOverflow2["YGO_VISIBLE"] = 0] = "YGO_VISIBLE";
  YGOverflow2[YGOverflow2["YGO_HIDDEN"] = 1] = "YGO_HIDDEN";
  YGOverflow2[YGOverflow2["YGO_SCROLL"] = 2] = "YGO_SCROLL";
})(YGOverflow || (YGOverflow = {}));
var YGDisplay;
(function(YGDisplay2) {
  YGDisplay2[YGDisplay2["YGD_FLEX"] = 0] = "YGD_FLEX";
  YGDisplay2[YGDisplay2["YGD_NONE"] = 1] = "YGD_NONE";
})(YGDisplay || (YGDisplay = {}));
var YGEdge;
(function(YGEdge2) {
  YGEdge2[YGEdge2["YGE_LEFT"] = 0] = "YGE_LEFT";
  YGEdge2[YGEdge2["YGE_TOP"] = 1] = "YGE_TOP";
  YGEdge2[YGEdge2["YGE_RIGHT"] = 2] = "YGE_RIGHT";
  YGEdge2[YGEdge2["YGE_BOTTOM"] = 3] = "YGE_BOTTOM";
  YGEdge2[YGEdge2["YGE_START"] = 4] = "YGE_START";
  YGEdge2[YGEdge2["YGE_END"] = 5] = "YGE_END";
  YGEdge2[YGEdge2["YGE_HORIZONTAL"] = 6] = "YGE_HORIZONTAL";
  YGEdge2[YGEdge2["YGE_VERTICAL"] = 7] = "YGE_VERTICAL";
  YGEdge2[YGEdge2["YGE_ALL"] = 8] = "YGE_ALL";
})(YGEdge || (YGEdge = {}));
var PointerFilterMode;
(function(PointerFilterMode2) {
  PointerFilterMode2[PointerFilterMode2["PFM_NONE"] = 0] = "PFM_NONE";
  PointerFilterMode2[PointerFilterMode2["PFM_BLOCK"] = 1] = "PFM_BLOCK";
})(PointerFilterMode || (PointerFilterMode = {}));
var ShowScrollBar;
(function(ShowScrollBar2) {
  ShowScrollBar2[ShowScrollBar2["SSB_BOTH"] = 0] = "SSB_BOTH";
  ShowScrollBar2[ShowScrollBar2["SSB_ONLY_VERTICAL"] = 1] = "SSB_ONLY_VERTICAL";
  ShowScrollBar2[ShowScrollBar2["SSB_ONLY_HORIZONTAL"] = 2] = "SSB_ONLY_HORIZONTAL";
  ShowScrollBar2[ShowScrollBar2["SSB_HIDDEN"] = 3] = "SSB_HIDDEN";
})(ShowScrollBar || (ShowScrollBar = {}));
function createBaseScrollPositionValue() {
  return { value: void 0 };
}
var ScrollPositionValue;
(function(ScrollPositionValue2) {
  function encode(message, writer = import_minimal72.default.Writer.create()) {
    switch (message.value?.$case) {
      case "position":
        Vector22.encode(message.value.position, writer.uint32(10).fork()).ldelim();
        break;
      case "reference":
        writer.uint32(18).string(message.value.reference);
        break;
    }
    return writer;
  }
  ScrollPositionValue2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal72.default.Reader ? input : import_minimal72.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseScrollPositionValue();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.value = { $case: "position", position: Vector22.decode(reader, reader.uint32()) };
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.value = { $case: "reference", reference: reader.string() };
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  ScrollPositionValue2.decode = decode;
})(ScrollPositionValue || (ScrollPositionValue = {}));
function createBasePBUiTransform() {
  return {
    parent: 0,
    rightOf: 0,
    alignContent: void 0,
    alignItems: void 0,
    flexWrap: void 0,
    flexShrink: void 0,
    positionType: 0,
    alignSelf: 0,
    flexDirection: 0,
    justifyContent: 0,
    overflow: 0,
    display: 0,
    flexBasisUnit: 0,
    flexBasis: 0,
    flexGrow: 0,
    widthUnit: 0,
    width: 0,
    heightUnit: 0,
    height: 0,
    minWidthUnit: 0,
    minWidth: 0,
    minHeightUnit: 0,
    minHeight: 0,
    maxWidthUnit: 0,
    maxWidth: 0,
    maxHeightUnit: 0,
    maxHeight: 0,
    positionLeftUnit: 0,
    positionLeft: 0,
    positionTopUnit: 0,
    positionTop: 0,
    positionRightUnit: 0,
    positionRight: 0,
    positionBottomUnit: 0,
    positionBottom: 0,
    marginLeftUnit: 0,
    marginLeft: 0,
    marginTopUnit: 0,
    marginTop: 0,
    marginRightUnit: 0,
    marginRight: 0,
    marginBottomUnit: 0,
    marginBottom: 0,
    paddingLeftUnit: 0,
    paddingLeft: 0,
    paddingTopUnit: 0,
    paddingTop: 0,
    paddingRightUnit: 0,
    paddingRight: 0,
    paddingBottomUnit: 0,
    paddingBottom: 0,
    pointerFilter: void 0,
    borderLeftWidthUnit: void 0,
    borderLeftWidth: void 0,
    borderTopWidthUnit: void 0,
    borderTopWidth: void 0,
    borderRightWidthUnit: void 0,
    borderRightWidth: void 0,
    borderBottomWidthUnit: void 0,
    borderBottomWidth: void 0,
    borderTopLeftRadiusUnit: void 0,
    borderTopLeftRadius: void 0,
    borderTopRightRadiusUnit: void 0,
    borderTopRightRadius: void 0,
    borderBottomLeftRadiusUnit: void 0,
    borderBottomLeftRadius: void 0,
    borderBottomRightRadiusUnit: void 0,
    borderBottomRightRadius: void 0,
    borderTopColor: void 0,
    borderBottomColor: void 0,
    borderLeftColor: void 0,
    borderRightColor: void 0,
    opacity: void 0,
    elementId: void 0,
    scrollPosition: void 0,
    scrollVisible: void 0,
    zIndex: void 0
  };
}
var PBUiTransform;
(function(PBUiTransform2) {
  function encode(message, writer = import_minimal72.default.Writer.create()) {
    if (message.parent !== 0) {
      writer.uint32(8).int32(message.parent);
    }
    if (message.rightOf !== 0) {
      writer.uint32(16).int32(message.rightOf);
    }
    if (message.alignContent !== void 0) {
      writer.uint32(24).int32(message.alignContent);
    }
    if (message.alignItems !== void 0) {
      writer.uint32(32).int32(message.alignItems);
    }
    if (message.flexWrap !== void 0) {
      writer.uint32(40).int32(message.flexWrap);
    }
    if (message.flexShrink !== void 0) {
      writer.uint32(53).float(message.flexShrink);
    }
    if (message.positionType !== 0) {
      writer.uint32(56).int32(message.positionType);
    }
    if (message.alignSelf !== 0) {
      writer.uint32(64).int32(message.alignSelf);
    }
    if (message.flexDirection !== 0) {
      writer.uint32(72).int32(message.flexDirection);
    }
    if (message.justifyContent !== 0) {
      writer.uint32(80).int32(message.justifyContent);
    }
    if (message.overflow !== 0) {
      writer.uint32(88).int32(message.overflow);
    }
    if (message.display !== 0) {
      writer.uint32(96).int32(message.display);
    }
    if (message.flexBasisUnit !== 0) {
      writer.uint32(104).int32(message.flexBasisUnit);
    }
    if (message.flexBasis !== 0) {
      writer.uint32(117).float(message.flexBasis);
    }
    if (message.flexGrow !== 0) {
      writer.uint32(125).float(message.flexGrow);
    }
    if (message.widthUnit !== 0) {
      writer.uint32(128).int32(message.widthUnit);
    }
    if (message.width !== 0) {
      writer.uint32(141).float(message.width);
    }
    if (message.heightUnit !== 0) {
      writer.uint32(144).int32(message.heightUnit);
    }
    if (message.height !== 0) {
      writer.uint32(157).float(message.height);
    }
    if (message.minWidthUnit !== 0) {
      writer.uint32(160).int32(message.minWidthUnit);
    }
    if (message.minWidth !== 0) {
      writer.uint32(173).float(message.minWidth);
    }
    if (message.minHeightUnit !== 0) {
      writer.uint32(176).int32(message.minHeightUnit);
    }
    if (message.minHeight !== 0) {
      writer.uint32(189).float(message.minHeight);
    }
    if (message.maxWidthUnit !== 0) {
      writer.uint32(192).int32(message.maxWidthUnit);
    }
    if (message.maxWidth !== 0) {
      writer.uint32(205).float(message.maxWidth);
    }
    if (message.maxHeightUnit !== 0) {
      writer.uint32(208).int32(message.maxHeightUnit);
    }
    if (message.maxHeight !== 0) {
      writer.uint32(221).float(message.maxHeight);
    }
    if (message.positionLeftUnit !== 0) {
      writer.uint32(224).int32(message.positionLeftUnit);
    }
    if (message.positionLeft !== 0) {
      writer.uint32(237).float(message.positionLeft);
    }
    if (message.positionTopUnit !== 0) {
      writer.uint32(240).int32(message.positionTopUnit);
    }
    if (message.positionTop !== 0) {
      writer.uint32(253).float(message.positionTop);
    }
    if (message.positionRightUnit !== 0) {
      writer.uint32(256).int32(message.positionRightUnit);
    }
    if (message.positionRight !== 0) {
      writer.uint32(269).float(message.positionRight);
    }
    if (message.positionBottomUnit !== 0) {
      writer.uint32(272).int32(message.positionBottomUnit);
    }
    if (message.positionBottom !== 0) {
      writer.uint32(285).float(message.positionBottom);
    }
    if (message.marginLeftUnit !== 0) {
      writer.uint32(288).int32(message.marginLeftUnit);
    }
    if (message.marginLeft !== 0) {
      writer.uint32(301).float(message.marginLeft);
    }
    if (message.marginTopUnit !== 0) {
      writer.uint32(304).int32(message.marginTopUnit);
    }
    if (message.marginTop !== 0) {
      writer.uint32(317).float(message.marginTop);
    }
    if (message.marginRightUnit !== 0) {
      writer.uint32(320).int32(message.marginRightUnit);
    }
    if (message.marginRight !== 0) {
      writer.uint32(333).float(message.marginRight);
    }
    if (message.marginBottomUnit !== 0) {
      writer.uint32(336).int32(message.marginBottomUnit);
    }
    if (message.marginBottom !== 0) {
      writer.uint32(349).float(message.marginBottom);
    }
    if (message.paddingLeftUnit !== 0) {
      writer.uint32(352).int32(message.paddingLeftUnit);
    }
    if (message.paddingLeft !== 0) {
      writer.uint32(365).float(message.paddingLeft);
    }
    if (message.paddingTopUnit !== 0) {
      writer.uint32(368).int32(message.paddingTopUnit);
    }
    if (message.paddingTop !== 0) {
      writer.uint32(381).float(message.paddingTop);
    }
    if (message.paddingRightUnit !== 0) {
      writer.uint32(384).int32(message.paddingRightUnit);
    }
    if (message.paddingRight !== 0) {
      writer.uint32(397).float(message.paddingRight);
    }
    if (message.paddingBottomUnit !== 0) {
      writer.uint32(400).int32(message.paddingBottomUnit);
    }
    if (message.paddingBottom !== 0) {
      writer.uint32(413).float(message.paddingBottom);
    }
    if (message.pointerFilter !== void 0) {
      writer.uint32(416).int32(message.pointerFilter);
    }
    if (message.borderLeftWidthUnit !== void 0) {
      writer.uint32(424).int32(message.borderLeftWidthUnit);
    }
    if (message.borderLeftWidth !== void 0) {
      writer.uint32(437).float(message.borderLeftWidth);
    }
    if (message.borderTopWidthUnit !== void 0) {
      writer.uint32(440).int32(message.borderTopWidthUnit);
    }
    if (message.borderTopWidth !== void 0) {
      writer.uint32(453).float(message.borderTopWidth);
    }
    if (message.borderRightWidthUnit !== void 0) {
      writer.uint32(456).int32(message.borderRightWidthUnit);
    }
    if (message.borderRightWidth !== void 0) {
      writer.uint32(469).float(message.borderRightWidth);
    }
    if (message.borderBottomWidthUnit !== void 0) {
      writer.uint32(472).int32(message.borderBottomWidthUnit);
    }
    if (message.borderBottomWidth !== void 0) {
      writer.uint32(485).float(message.borderBottomWidth);
    }
    if (message.borderTopLeftRadiusUnit !== void 0) {
      writer.uint32(488).int32(message.borderTopLeftRadiusUnit);
    }
    if (message.borderTopLeftRadius !== void 0) {
      writer.uint32(501).float(message.borderTopLeftRadius);
    }
    if (message.borderTopRightRadiusUnit !== void 0) {
      writer.uint32(504).int32(message.borderTopRightRadiusUnit);
    }
    if (message.borderTopRightRadius !== void 0) {
      writer.uint32(517).float(message.borderTopRightRadius);
    }
    if (message.borderBottomLeftRadiusUnit !== void 0) {
      writer.uint32(520).int32(message.borderBottomLeftRadiusUnit);
    }
    if (message.borderBottomLeftRadius !== void 0) {
      writer.uint32(533).float(message.borderBottomLeftRadius);
    }
    if (message.borderBottomRightRadiusUnit !== void 0) {
      writer.uint32(536).int32(message.borderBottomRightRadiusUnit);
    }
    if (message.borderBottomRightRadius !== void 0) {
      writer.uint32(549).float(message.borderBottomRightRadius);
    }
    if (message.borderTopColor !== void 0) {
      Color42.encode(message.borderTopColor, writer.uint32(554).fork()).ldelim();
    }
    if (message.borderBottomColor !== void 0) {
      Color42.encode(message.borderBottomColor, writer.uint32(562).fork()).ldelim();
    }
    if (message.borderLeftColor !== void 0) {
      Color42.encode(message.borderLeftColor, writer.uint32(570).fork()).ldelim();
    }
    if (message.borderRightColor !== void 0) {
      Color42.encode(message.borderRightColor, writer.uint32(578).fork()).ldelim();
    }
    if (message.opacity !== void 0) {
      writer.uint32(589).float(message.opacity);
    }
    if (message.elementId !== void 0) {
      writer.uint32(594).string(message.elementId);
    }
    if (message.scrollPosition !== void 0) {
      ScrollPositionValue.encode(message.scrollPosition, writer.uint32(602).fork()).ldelim();
    }
    if (message.scrollVisible !== void 0) {
      writer.uint32(608).int32(message.scrollVisible);
    }
    if (message.zIndex !== void 0) {
      writer.uint32(616).int32(message.zIndex);
    }
    return writer;
  }
  PBUiTransform2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal72.default.Reader ? input : import_minimal72.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBUiTransform();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.parent = reader.int32();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.rightOf = reader.int32();
          continue;
        case 3:
          if (tag !== 24) {
            break;
          }
          message.alignContent = reader.int32();
          continue;
        case 4:
          if (tag !== 32) {
            break;
          }
          message.alignItems = reader.int32();
          continue;
        case 5:
          if (tag !== 40) {
            break;
          }
          message.flexWrap = reader.int32();
          continue;
        case 6:
          if (tag !== 53) {
            break;
          }
          message.flexShrink = reader.float();
          continue;
        case 7:
          if (tag !== 56) {
            break;
          }
          message.positionType = reader.int32();
          continue;
        case 8:
          if (tag !== 64) {
            break;
          }
          message.alignSelf = reader.int32();
          continue;
        case 9:
          if (tag !== 72) {
            break;
          }
          message.flexDirection = reader.int32();
          continue;
        case 10:
          if (tag !== 80) {
            break;
          }
          message.justifyContent = reader.int32();
          continue;
        case 11:
          if (tag !== 88) {
            break;
          }
          message.overflow = reader.int32();
          continue;
        case 12:
          if (tag !== 96) {
            break;
          }
          message.display = reader.int32();
          continue;
        case 13:
          if (tag !== 104) {
            break;
          }
          message.flexBasisUnit = reader.int32();
          continue;
        case 14:
          if (tag !== 117) {
            break;
          }
          message.flexBasis = reader.float();
          continue;
        case 15:
          if (tag !== 125) {
            break;
          }
          message.flexGrow = reader.float();
          continue;
        case 16:
          if (tag !== 128) {
            break;
          }
          message.widthUnit = reader.int32();
          continue;
        case 17:
          if (tag !== 141) {
            break;
          }
          message.width = reader.float();
          continue;
        case 18:
          if (tag !== 144) {
            break;
          }
          message.heightUnit = reader.int32();
          continue;
        case 19:
          if (tag !== 157) {
            break;
          }
          message.height = reader.float();
          continue;
        case 20:
          if (tag !== 160) {
            break;
          }
          message.minWidthUnit = reader.int32();
          continue;
        case 21:
          if (tag !== 173) {
            break;
          }
          message.minWidth = reader.float();
          continue;
        case 22:
          if (tag !== 176) {
            break;
          }
          message.minHeightUnit = reader.int32();
          continue;
        case 23:
          if (tag !== 189) {
            break;
          }
          message.minHeight = reader.float();
          continue;
        case 24:
          if (tag !== 192) {
            break;
          }
          message.maxWidthUnit = reader.int32();
          continue;
        case 25:
          if (tag !== 205) {
            break;
          }
          message.maxWidth = reader.float();
          continue;
        case 26:
          if (tag !== 208) {
            break;
          }
          message.maxHeightUnit = reader.int32();
          continue;
        case 27:
          if (tag !== 221) {
            break;
          }
          message.maxHeight = reader.float();
          continue;
        case 28:
          if (tag !== 224) {
            break;
          }
          message.positionLeftUnit = reader.int32();
          continue;
        case 29:
          if (tag !== 237) {
            break;
          }
          message.positionLeft = reader.float();
          continue;
        case 30:
          if (tag !== 240) {
            break;
          }
          message.positionTopUnit = reader.int32();
          continue;
        case 31:
          if (tag !== 253) {
            break;
          }
          message.positionTop = reader.float();
          continue;
        case 32:
          if (tag !== 256) {
            break;
          }
          message.positionRightUnit = reader.int32();
          continue;
        case 33:
          if (tag !== 269) {
            break;
          }
          message.positionRight = reader.float();
          continue;
        case 34:
          if (tag !== 272) {
            break;
          }
          message.positionBottomUnit = reader.int32();
          continue;
        case 35:
          if (tag !== 285) {
            break;
          }
          message.positionBottom = reader.float();
          continue;
        case 36:
          if (tag !== 288) {
            break;
          }
          message.marginLeftUnit = reader.int32();
          continue;
        case 37:
          if (tag !== 301) {
            break;
          }
          message.marginLeft = reader.float();
          continue;
        case 38:
          if (tag !== 304) {
            break;
          }
          message.marginTopUnit = reader.int32();
          continue;
        case 39:
          if (tag !== 317) {
            break;
          }
          message.marginTop = reader.float();
          continue;
        case 40:
          if (tag !== 320) {
            break;
          }
          message.marginRightUnit = reader.int32();
          continue;
        case 41:
          if (tag !== 333) {
            break;
          }
          message.marginRight = reader.float();
          continue;
        case 42:
          if (tag !== 336) {
            break;
          }
          message.marginBottomUnit = reader.int32();
          continue;
        case 43:
          if (tag !== 349) {
            break;
          }
          message.marginBottom = reader.float();
          continue;
        case 44:
          if (tag !== 352) {
            break;
          }
          message.paddingLeftUnit = reader.int32();
          continue;
        case 45:
          if (tag !== 365) {
            break;
          }
          message.paddingLeft = reader.float();
          continue;
        case 46:
          if (tag !== 368) {
            break;
          }
          message.paddingTopUnit = reader.int32();
          continue;
        case 47:
          if (tag !== 381) {
            break;
          }
          message.paddingTop = reader.float();
          continue;
        case 48:
          if (tag !== 384) {
            break;
          }
          message.paddingRightUnit = reader.int32();
          continue;
        case 49:
          if (tag !== 397) {
            break;
          }
          message.paddingRight = reader.float();
          continue;
        case 50:
          if (tag !== 400) {
            break;
          }
          message.paddingBottomUnit = reader.int32();
          continue;
        case 51:
          if (tag !== 413) {
            break;
          }
          message.paddingBottom = reader.float();
          continue;
        case 52:
          if (tag !== 416) {
            break;
          }
          message.pointerFilter = reader.int32();
          continue;
        case 53:
          if (tag !== 424) {
            break;
          }
          message.borderLeftWidthUnit = reader.int32();
          continue;
        case 54:
          if (tag !== 437) {
            break;
          }
          message.borderLeftWidth = reader.float();
          continue;
        case 55:
          if (tag !== 440) {
            break;
          }
          message.borderTopWidthUnit = reader.int32();
          continue;
        case 56:
          if (tag !== 453) {
            break;
          }
          message.borderTopWidth = reader.float();
          continue;
        case 57:
          if (tag !== 456) {
            break;
          }
          message.borderRightWidthUnit = reader.int32();
          continue;
        case 58:
          if (tag !== 469) {
            break;
          }
          message.borderRightWidth = reader.float();
          continue;
        case 59:
          if (tag !== 472) {
            break;
          }
          message.borderBottomWidthUnit = reader.int32();
          continue;
        case 60:
          if (tag !== 485) {
            break;
          }
          message.borderBottomWidth = reader.float();
          continue;
        case 61:
          if (tag !== 488) {
            break;
          }
          message.borderTopLeftRadiusUnit = reader.int32();
          continue;
        case 62:
          if (tag !== 501) {
            break;
          }
          message.borderTopLeftRadius = reader.float();
          continue;
        case 63:
          if (tag !== 504) {
            break;
          }
          message.borderTopRightRadiusUnit = reader.int32();
          continue;
        case 64:
          if (tag !== 517) {
            break;
          }
          message.borderTopRightRadius = reader.float();
          continue;
        case 65:
          if (tag !== 520) {
            break;
          }
          message.borderBottomLeftRadiusUnit = reader.int32();
          continue;
        case 66:
          if (tag !== 533) {
            break;
          }
          message.borderBottomLeftRadius = reader.float();
          continue;
        case 67:
          if (tag !== 536) {
            break;
          }
          message.borderBottomRightRadiusUnit = reader.int32();
          continue;
        case 68:
          if (tag !== 549) {
            break;
          }
          message.borderBottomRightRadius = reader.float();
          continue;
        case 69:
          if (tag !== 554) {
            break;
          }
          message.borderTopColor = Color42.decode(reader, reader.uint32());
          continue;
        case 70:
          if (tag !== 562) {
            break;
          }
          message.borderBottomColor = Color42.decode(reader, reader.uint32());
          continue;
        case 71:
          if (tag !== 570) {
            break;
          }
          message.borderLeftColor = Color42.decode(reader, reader.uint32());
          continue;
        case 72:
          if (tag !== 578) {
            break;
          }
          message.borderRightColor = Color42.decode(reader, reader.uint32());
          continue;
        case 73:
          if (tag !== 589) {
            break;
          }
          message.opacity = reader.float();
          continue;
        case 74:
          if (tag !== 594) {
            break;
          }
          message.elementId = reader.string();
          continue;
        case 75:
          if (tag !== 602) {
            break;
          }
          message.scrollPosition = ScrollPositionValue.decode(reader, reader.uint32());
          continue;
        case 76:
          if (tag !== 608) {
            break;
          }
          message.scrollVisible = reader.int32();
          continue;
        case 77:
          if (tag !== 616) {
            break;
          }
          message.zIndex = reader.int32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBUiTransform2.decode = decode;
})(PBUiTransform || (PBUiTransform = {}));

// node_modules/@dcl/ecs/dist/components/generated/UiTransform.gen.js
var UiTransformSchema = {
  COMPONENT_ID: 1050,
  serialize(value, builder) {
    const writer = PBUiTransform.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBUiTransform.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBUiTransform.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBUiTransform"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/video_event.gen.js
var import_minimal73 = __toESM(require_minimal2());
var VideoState;
(function(VideoState2) {
  VideoState2[VideoState2["VS_NONE"] = 0] = "VS_NONE";
  VideoState2[VideoState2["VS_ERROR"] = 1] = "VS_ERROR";
  VideoState2[VideoState2["VS_LOADING"] = 2] = "VS_LOADING";
  VideoState2[VideoState2["VS_READY"] = 3] = "VS_READY";
  VideoState2[VideoState2["VS_PLAYING"] = 4] = "VS_PLAYING";
  VideoState2[VideoState2["VS_BUFFERING"] = 5] = "VS_BUFFERING";
  VideoState2[VideoState2["VS_SEEKING"] = 6] = "VS_SEEKING";
  VideoState2[VideoState2["VS_PAUSED"] = 7] = "VS_PAUSED";
})(VideoState || (VideoState = {}));
function createBasePBVideoEvent() {
  return { timestamp: 0, tickNumber: 0, currentOffset: 0, videoLength: 0, state: 0 };
}
var PBVideoEvent;
(function(PBVideoEvent2) {
  function encode(message, writer = import_minimal73.default.Writer.create()) {
    if (message.timestamp !== 0) {
      writer.uint32(8).uint32(message.timestamp);
    }
    if (message.tickNumber !== 0) {
      writer.uint32(16).uint32(message.tickNumber);
    }
    if (message.currentOffset !== 0) {
      writer.uint32(29).float(message.currentOffset);
    }
    if (message.videoLength !== 0) {
      writer.uint32(37).float(message.videoLength);
    }
    if (message.state !== 0) {
      writer.uint32(40).int32(message.state);
    }
    return writer;
  }
  PBVideoEvent2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal73.default.Reader ? input : import_minimal73.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBVideoEvent();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.timestamp = reader.uint32();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.tickNumber = reader.uint32();
          continue;
        case 3:
          if (tag !== 29) {
            break;
          }
          message.currentOffset = reader.float();
          continue;
        case 4:
          if (tag !== 37) {
            break;
          }
          message.videoLength = reader.float();
          continue;
        case 5:
          if (tag !== 40) {
            break;
          }
          message.state = reader.int32();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBVideoEvent2.decode = decode;
})(PBVideoEvent || (PBVideoEvent = {}));

// node_modules/@dcl/ecs/dist/components/generated/VideoEvent.gen.js
var VideoEventSchema = {
  COMPONENT_ID: 1044,
  serialize(value, builder) {
    const writer = PBVideoEvent.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBVideoEvent.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBVideoEvent.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBVideoEvent"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/video_player.gen.js
var import_minimal74 = __toESM(require_minimal2());
function createBasePBVideoPlayer() {
  return {
    src: "",
    playing: void 0,
    position: void 0,
    volume: void 0,
    playbackRate: void 0,
    loop: void 0,
    spatial: void 0,
    spatialMinDistance: void 0,
    spatialMaxDistance: void 0
  };
}
var PBVideoPlayer;
(function(PBVideoPlayer2) {
  function encode(message, writer = import_minimal74.default.Writer.create()) {
    if (message.src !== "") {
      writer.uint32(10).string(message.src);
    }
    if (message.playing !== void 0) {
      writer.uint32(16).bool(message.playing);
    }
    if (message.position !== void 0) {
      writer.uint32(29).float(message.position);
    }
    if (message.volume !== void 0) {
      writer.uint32(37).float(message.volume);
    }
    if (message.playbackRate !== void 0) {
      writer.uint32(45).float(message.playbackRate);
    }
    if (message.loop !== void 0) {
      writer.uint32(48).bool(message.loop);
    }
    if (message.spatial !== void 0) {
      writer.uint32(56).bool(message.spatial);
    }
    if (message.spatialMinDistance !== void 0) {
      writer.uint32(69).float(message.spatialMinDistance);
    }
    if (message.spatialMaxDistance !== void 0) {
      writer.uint32(77).float(message.spatialMaxDistance);
    }
    return writer;
  }
  PBVideoPlayer2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal74.default.Reader ? input : import_minimal74.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBVideoPlayer();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.src = reader.string();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.playing = reader.bool();
          continue;
        case 3:
          if (tag !== 29) {
            break;
          }
          message.position = reader.float();
          continue;
        case 4:
          if (tag !== 37) {
            break;
          }
          message.volume = reader.float();
          continue;
        case 5:
          if (tag !== 45) {
            break;
          }
          message.playbackRate = reader.float();
          continue;
        case 6:
          if (tag !== 48) {
            break;
          }
          message.loop = reader.bool();
          continue;
        case 7:
          if (tag !== 56) {
            break;
          }
          message.spatial = reader.bool();
          continue;
        case 8:
          if (tag !== 69) {
            break;
          }
          message.spatialMinDistance = reader.float();
          continue;
        case 9:
          if (tag !== 77) {
            break;
          }
          message.spatialMaxDistance = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBVideoPlayer2.decode = decode;
})(PBVideoPlayer || (PBVideoPlayer = {}));

// node_modules/@dcl/ecs/dist/components/generated/VideoPlayer.gen.js
var VideoPlayerSchema = {
  COMPONENT_ID: 1043,
  serialize(value, builder) {
    const writer = PBVideoPlayer.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBVideoPlayer.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBVideoPlayer.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBVideoPlayer"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/virtual_camera.gen.js
var import_minimal76 = __toESM(require_minimal2());

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/common/camera_transition.gen.js
var import_minimal75 = __toESM(require_minimal2());
function createBaseCameraTransition() {
  return { transitionMode: void 0 };
}
var CameraTransition;
(function(CameraTransition2) {
  function encode(message, writer = import_minimal75.default.Writer.create()) {
    switch (message.transitionMode?.$case) {
      case "time":
        writer.uint32(13).float(message.transitionMode.time);
        break;
      case "speed":
        writer.uint32(21).float(message.transitionMode.speed);
        break;
    }
    return writer;
  }
  CameraTransition2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal75.default.Reader ? input : import_minimal75.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseCameraTransition();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 13) {
            break;
          }
          message.transitionMode = { $case: "time", time: reader.float() };
          continue;
        case 2:
          if (tag !== 21) {
            break;
          }
          message.transitionMode = { $case: "speed", speed: reader.float() };
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  CameraTransition2.decode = decode;
})(CameraTransition || (CameraTransition = {}));

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/virtual_camera.gen.js
function createBasePBVirtualCamera() {
  return { defaultTransition: void 0, lookAtEntity: void 0, fov: void 0 };
}
var PBVirtualCamera;
(function(PBVirtualCamera2) {
  function encode(message, writer = import_minimal76.default.Writer.create()) {
    if (message.defaultTransition !== void 0) {
      CameraTransition.encode(message.defaultTransition, writer.uint32(10).fork()).ldelim();
    }
    if (message.lookAtEntity !== void 0) {
      writer.uint32(16).uint32(message.lookAtEntity);
    }
    if (message.fov !== void 0) {
      writer.uint32(29).float(message.fov);
    }
    return writer;
  }
  PBVirtualCamera2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal76.default.Reader ? input : import_minimal76.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBVirtualCamera();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.defaultTransition = CameraTransition.decode(reader, reader.uint32());
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.lookAtEntity = reader.uint32();
          continue;
        case 3:
          if (tag !== 29) {
            break;
          }
          message.fov = reader.float();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBVirtualCamera2.decode = decode;
})(PBVirtualCamera || (PBVirtualCamera = {}));

// node_modules/@dcl/ecs/dist/components/generated/VirtualCamera.gen.js
var VirtualCameraSchema = {
  COMPONENT_ID: 1076,
  serialize(value, builder) {
    const writer = PBVirtualCamera.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBVirtualCamera.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBVirtualCamera.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBVirtualCamera"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/visibility_component.gen.js
var import_minimal77 = __toESM(require_minimal2());
function createBasePBVisibilityComponent() {
  return { visible: void 0, propagateToChildren: void 0 };
}
var PBVisibilityComponent;
(function(PBVisibilityComponent2) {
  function encode(message, writer = import_minimal77.default.Writer.create()) {
    if (message.visible !== void 0) {
      writer.uint32(8).bool(message.visible);
    }
    if (message.propagateToChildren !== void 0) {
      writer.uint32(16).bool(message.propagateToChildren);
    }
    return writer;
  }
  PBVisibilityComponent2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal77.default.Reader ? input : import_minimal77.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBasePBVisibilityComponent();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.visible = reader.bool();
          continue;
        case 2:
          if (tag !== 16) {
            break;
          }
          message.propagateToChildren = reader.bool();
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  PBVisibilityComponent2.decode = decode;
})(PBVisibilityComponent || (PBVisibilityComponent = {}));

// node_modules/@dcl/ecs/dist/components/generated/VisibilityComponent.gen.js
var VisibilityComponentSchema = {
  COMPONENT_ID: 1081,
  serialize(value, builder) {
    const writer = PBVisibilityComponent.encode(value);
    const buffer2 = new Uint8Array(writer.finish(), 0, writer.len);
    builder.writeBuffer(buffer2, false);
  },
  deserialize(reader) {
    return PBVisibilityComponent.decode(reader.buffer(), reader.remainingBytes());
  },
  create() {
    return PBVisibilityComponent.decode(new Uint8Array());
  },
  jsonSchema: {
    type: "object",
    properties: {},
    serializationType: "protocol-buffer",
    protocolBuffer: "PBVisibilityComponent"
  }
};

// node_modules/@dcl/ecs/dist/components/generated/index.gen.js
var Animator2 = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::Animator", AnimatorSchema);
var AssetLoad = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::AssetLoad", AssetLoadSchema);
var AssetLoadLoadingState = (engine6) => /* @__PURE__ */ engine6.defineValueSetComponentFromSchema("core::AssetLoadLoadingState", AssetLoadLoadingStateSchema, {
  timestampFunction: (t) => t.timestamp,
  maxElements: 100
});
var AudioAnalysis = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::AudioAnalysis", AudioAnalysisSchema);
var AudioEvent = (engine6) => /* @__PURE__ */ engine6.defineValueSetComponentFromSchema("core::AudioEvent", AudioEventSchema, {
  timestampFunction: (t) => t.timestamp,
  maxElements: 100
});
var AudioSource2 = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::AudioSource", AudioSourceSchema);
var AudioStream = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::AudioStream", AudioStreamSchema);
var AvatarAttach = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::AvatarAttach", AvatarAttachSchema);
var AvatarBase = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::AvatarBase", AvatarBaseSchema);
var AvatarEmoteCommand = (engine6) => /* @__PURE__ */ engine6.defineValueSetComponentFromSchema("core::AvatarEmoteCommand", AvatarEmoteCommandSchema, {
  timestampFunction: (t) => t.timestamp,
  maxElements: 100
});
var AvatarEquippedData = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::AvatarEquippedData", AvatarEquippedDataSchema);
var AvatarLocomotionSettings = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::AvatarLocomotionSettings", AvatarLocomotionSettingsSchema);
var AvatarModifierArea = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::AvatarModifierArea", AvatarModifierAreaSchema);
var AvatarNametag = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::AvatarNametag", AvatarNametagSchema);
var AvatarShape = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::AvatarShape", AvatarShapeSchema);
var Billboard2 = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::Billboard", BillboardSchema);
var CameraLayer = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::CameraLayer", CameraLayerSchema);
var CameraLayers = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::CameraLayers", CameraLayersSchema);
var CameraMode = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::CameraMode", CameraModeSchema);
var CameraModeArea = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::CameraModeArea", CameraModeAreaSchema);
var EngineInfo = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::EngineInfo", EngineInfoSchema);
var EnvironmentFog = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::EnvironmentFog", EnvironmentFogSchema);
var ExplorerItemPurchaseResult = (engine6) => /* @__PURE__ */ engine6.defineValueSetComponentFromSchema("core::ExplorerItemPurchaseResult", ExplorerItemPurchaseResultSchema, {
  timestampFunction: (t) => t.timestamp,
  maxElements: 100
});
var ExplorerUiEventsResult = (engine6) => /* @__PURE__ */ engine6.defineValueSetComponentFromSchema("core::ExplorerUiEventsResult", ExplorerUiEventsResultSchema, {
  timestampFunction: (t) => t.timestamp,
  maxElements: 100
});
var GltfContainer3 = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::GltfContainer", GltfContainerSchema);
var GltfContainerLoadingState2 = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::GltfContainerLoadingState", GltfContainerLoadingStateSchema);
var GltfNodeModifiers2 = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::GltfNodeModifiers", GltfNodeModifiersSchema);
var InputModifier = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::InputModifier", InputModifierSchema);
var LightSource = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::LightSource", LightSourceSchema);
var MainCamera = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::MainCamera", MainCameraSchema);
var Material2 = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::Material", MaterialSchema);
var MeshCollider2 = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::MeshCollider", MeshColliderSchema);
var MeshRenderer2 = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::MeshRenderer", MeshRendererSchema);
var NftShape = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::NftShape", NftShapeSchema);
var ParticleSystem = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::ParticleSystem", ParticleSystemSchema);
var PhysicsCombinedForce = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::PhysicsCombinedForce", PhysicsCombinedForceSchema);
var PhysicsCombinedImpulse = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::PhysicsCombinedImpulse", PhysicsCombinedImpulseSchema);
var PlayerIdentityData = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::PlayerIdentityData", PlayerIdentityDataSchema);
var PointerEvents = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::PointerEvents", PointerEventsSchema);
var PointerEventsResult = (engine6) => /* @__PURE__ */ engine6.defineValueSetComponentFromSchema("core::PointerEventsResult", PointerEventsResultSchema, {
  timestampFunction: (t) => t.timestamp,
  maxElements: 100
});
var PointerLock = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::PointerLock", PointerLockSchema);
var PrimaryPointerInfo = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::PrimaryPointerInfo", PrimaryPointerInfoSchema);
var Raycast = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::Raycast", RaycastSchema);
var RaycastResult = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::RaycastResult", RaycastResultSchema);
var RealmInfo = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::RealmInfo", RealmInfoSchema);
var Skybox = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::Skybox", SkyboxSchema);
var SkyboxTime = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::SkyboxTime", SkyboxTimeSchema);
var Sun = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::Sun", SunSchema);
var TextShape = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::TextShape", TextShapeSchema);
var TextureCamera = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::TextureCamera", TextureCameraSchema);
var TouchScreenControls = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::TouchScreenControls", TouchScreenControlsSchema);
var TriggerArea = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::TriggerArea", TriggerAreaSchema);
var TriggerAreaResult = (engine6) => /* @__PURE__ */ engine6.defineValueSetComponentFromSchema("core::TriggerAreaResult", TriggerAreaResultSchema, {
  timestampFunction: (t) => t.timestamp,
  maxElements: 100
});
var Tween3 = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::Tween", TweenSchema);
var TweenSequence2 = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::TweenSequence", TweenSequenceSchema);
var TweenState = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::TweenState", TweenStateSchema);
var UiBackground = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::UiBackground", UiBackgroundSchema);
var UiCanvasInformation = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::UiCanvasInformation", UiCanvasInformationSchema);
var UiDropdown = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::UiDropdown", UiDropdownSchema);
var UiDropdownResult = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::UiDropdownResult", UiDropdownResultSchema);
var UiInput = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::UiInput", UiInputSchema);
var UiInputBinding = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::UiInputBinding", UiInputBindingSchema);
var UiInputResult = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::UiInputResult", UiInputResultSchema);
var UiText = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::UiText", UiTextSchema);
var UiTransform = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::UiTransform", UiTransformSchema);
var VideoEvent = (engine6) => /* @__PURE__ */ engine6.defineValueSetComponentFromSchema("core::VideoEvent", VideoEventSchema, {
  timestampFunction: (t) => t.timestamp,
  maxElements: 100
});
var VideoPlayer = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::VideoPlayer", VideoPlayerSchema);
var VirtualCamera = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::VirtualCamera", VirtualCameraSchema);
var VisibilityComponent = (engine6) => /* @__PURE__ */ engine6.defineComponentFromSchema("core::VisibilityComponent", VisibilityComponentSchema);
var componentDefinitionByName = {
  "core::Animator": Animator2,
  "core::AssetLoad": AssetLoad,
  "core::AssetLoadLoadingState": AssetLoadLoadingState,
  "core::AudioAnalysis": AudioAnalysis,
  "core::AudioEvent": AudioEvent,
  "core::AudioSource": AudioSource2,
  "core::AudioStream": AudioStream,
  "core::AvatarAttach": AvatarAttach,
  "core::AvatarBase": AvatarBase,
  "core::AvatarEmoteCommand": AvatarEmoteCommand,
  "core::AvatarEquippedData": AvatarEquippedData,
  "core::AvatarLocomotionSettings": AvatarLocomotionSettings,
  "core::AvatarModifierArea": AvatarModifierArea,
  "core::AvatarNametag": AvatarNametag,
  "core::AvatarShape": AvatarShape,
  "core::Billboard": Billboard2,
  "core::CameraLayer": CameraLayer,
  "core::CameraLayers": CameraLayers,
  "core::CameraMode": CameraMode,
  "core::CameraModeArea": CameraModeArea,
  "core::EngineInfo": EngineInfo,
  "core::EnvironmentFog": EnvironmentFog,
  "core::ExplorerItemPurchaseResult": ExplorerItemPurchaseResult,
  "core::ExplorerUiEventsResult": ExplorerUiEventsResult,
  "core::GltfContainer": GltfContainer3,
  "core::GltfContainerLoadingState": GltfContainerLoadingState2,
  "core::GltfNodeModifiers": GltfNodeModifiers2,
  "core::InputModifier": InputModifier,
  "core::LightSource": LightSource,
  "core::MainCamera": MainCamera,
  "core::Material": Material2,
  "core::MeshCollider": MeshCollider2,
  "core::MeshRenderer": MeshRenderer2,
  "core::NftShape": NftShape,
  "core::ParticleSystem": ParticleSystem,
  "core::PhysicsCombinedForce": PhysicsCombinedForce,
  "core::PhysicsCombinedImpulse": PhysicsCombinedImpulse,
  "core::PlayerIdentityData": PlayerIdentityData,
  "core::PointerEvents": PointerEvents,
  "core::PointerEventsResult": PointerEventsResult,
  "core::PointerLock": PointerLock,
  "core::PrimaryPointerInfo": PrimaryPointerInfo,
  "core::Raycast": Raycast,
  "core::RaycastResult": RaycastResult,
  "core::RealmInfo": RealmInfo,
  "core::Skybox": Skybox,
  "core::SkyboxTime": SkyboxTime,
  "core::Sun": Sun,
  "core::TextShape": TextShape,
  "core::TextureCamera": TextureCamera,
  "core::TouchScreenControls": TouchScreenControls,
  "core::TriggerArea": TriggerArea,
  "core::TriggerAreaResult": TriggerAreaResult,
  "core::Tween": Tween3,
  "core::TweenSequence": TweenSequence2,
  "core::TweenState": TweenState,
  "core::UiBackground": UiBackground,
  "core::UiCanvasInformation": UiCanvasInformation,
  "core::UiDropdown": UiDropdown,
  "core::UiDropdownResult": UiDropdownResult,
  "core::UiInput": UiInput,
  "core::UiInputBinding": UiInputBinding,
  "core::UiInputResult": UiInputResult,
  "core::UiText": UiText,
  "core::UiTransform": UiTransform,
  "core::VideoEvent": VideoEvent,
  "core::VideoPlayer": VideoPlayer,
  "core::VirtualCamera": VirtualCamera,
  "core::VisibilityComponent": VisibilityComponent
};

// node_modules/@dcl/ecs/dist/components/extended/AvatarEquippedData.js
function defineAvatarEquippedDataComponent(engine6) {
  const patchedSchema = { ...AvatarEquippedDataSchema };
  const origSerialize = patchedSchema.serialize;
  patchedSchema.serialize = (value, builder) => {
    origSerialize({ ...value, wearables: value.wearables ?? [], forceRender: value.forceRender ?? [] }, builder);
  };
  const theComponent = engine6.defineComponentFromSchema("core::AvatarEquippedData", patchedSchema);
  return theComponent;
}

// node_modules/@dcl/ecs/dist/components/extended/AvatarShape.js
function defineAvatarShapeComponent(engine6) {
  const patchedSchema = { ...AvatarShapeSchema };
  const origSerialize = patchedSchema.serialize;
  patchedSchema.serialize = (value, builder) => {
    origSerialize({ ...value, forceRender: value.forceRender ?? [] }, builder);
  };
  const theComponent = engine6.defineComponentFromSchema("core::AvatarShape", patchedSchema);
  return theComponent;
}

// node_modules/@dcl/ecs/dist/components/extended/MeshCollider.js
function defineMeshColliderComponent(engine6) {
  const theComponent = MeshCollider2(engine6);
  function getCollisionMask(layers) {
    if (Array.isArray(layers)) {
      return layers.map((item) => item).reduce((prev, item) => prev | item, 0);
    } else if (layers) {
      return layers;
    }
  }
  return {
    ...theComponent,
    setBox(entity, colliderLayers) {
      theComponent.createOrReplace(entity, {
        mesh: { $case: "box", box: {} },
        collisionMask: getCollisionMask(colliderLayers)
      });
    },
    setPlane(entity, colliderLayers) {
      theComponent.createOrReplace(entity, {
        mesh: { $case: "plane", plane: {} },
        collisionMask: getCollisionMask(colliderLayers)
      });
    },
    setCylinder(entity, radiusBottom, radiusTop, colliderLayers) {
      theComponent.createOrReplace(entity, {
        mesh: { $case: "cylinder", cylinder: { radiusBottom, radiusTop } },
        collisionMask: getCollisionMask(colliderLayers)
      });
    },
    setSphere(entity, colliderLayers) {
      theComponent.createOrReplace(entity, {
        mesh: { $case: "sphere", sphere: {} },
        collisionMask: getCollisionMask(colliderLayers)
      });
    }
  };
}

// node_modules/@dcl/ecs/dist/components/extended/Tween.js
function assertDuration(duration, apiName) {
  if (!Number.isFinite(duration) || duration < 0) {
    throw new Error(`${apiName}: duration must be a non-negative finite number`);
  }
}
function assertMoveRotateScaleAxesStartEnd(params, apiName) {
  if (!params.position && !params.rotation && !params.scale) {
    throw new Error(`${apiName}: at least one of position, rotation, or scale must be provided`);
  }
  if (params.position) {
    const pos = params.position;
    if (!pos.start || !pos.end) {
      throw new Error(`${apiName}: position must have both start and end`);
    }
  }
  if (params.rotation) {
    const rot = params.rotation;
    if (!rot.start || !rot.end) {
      throw new Error(`${apiName}: rotation must have both start and end`);
    }
  }
  if (params.scale) {
    const scl = params.scale;
    if (!scl.start || !scl.end) {
      throw new Error(`${apiName}: scale must have both start and end`);
    }
  }
}
var TweenHelper = {
  Move(move) {
    return {
      $case: "move",
      move
    };
  },
  MoveContinuous(moveContinuous) {
    return {
      $case: "moveContinuous",
      moveContinuous
    };
  },
  Rotate(rotate) {
    return {
      $case: "rotate",
      rotate
    };
  },
  RotateContinuous(rotateContinuous) {
    return {
      $case: "rotateContinuous",
      rotateContinuous
    };
  },
  Scale(scale) {
    return {
      $case: "scale",
      scale
    };
  },
  TextureMove(textureMove) {
    return {
      $case: "textureMove",
      textureMove
    };
  },
  TextureMoveContinuous(textureMoveContinuous) {
    return {
      $case: "textureMoveContinuous",
      textureMoveContinuous
    };
  },
  MoveRotateScale(params) {
    assertMoveRotateScaleAxesStartEnd(params, "Tween.Mode.MoveRotateScale");
    const moveRotateScale = {
      positionStart: params.position ? params.position.start : void 0,
      positionEnd: params.position ? params.position.end : void 0,
      rotationStart: params.rotation ? params.rotation.start : void 0,
      rotationEnd: params.rotation ? params.rotation.end : void 0,
      scaleStart: params.scale ? params.scale.start : void 0,
      scaleEnd: params.scale ? params.scale.end : void 0
    };
    return {
      $case: "moveRotateScale",
      moveRotateScale
    };
  }
};
function defineTweenComponent(engine6) {
  const theComponent = Tween3(engine6);
  return {
    ...theComponent,
    Mode: TweenHelper,
    setMove(entity, start2, end, duration, easingFunction = 0) {
      theComponent.createOrReplace(entity, {
        mode: {
          $case: "move",
          move: {
            start: start2,
            end
          }
        },
        duration,
        easingFunction,
        playing: true
      });
    },
    setScale(entity, start2, end, duration, easingFunction = 0) {
      theComponent.createOrReplace(entity, {
        mode: {
          $case: "scale",
          scale: {
            start: start2,
            end
          }
        },
        duration,
        easingFunction,
        playing: true
      });
    },
    setRotate(entity, start2, end, duration, easingFunction = 0) {
      theComponent.createOrReplace(entity, {
        mode: {
          $case: "rotate",
          rotate: {
            start: start2,
            end
          }
        },
        duration,
        easingFunction,
        playing: true
      });
    },
    setTextureMove(entity, start2, end, duration, movementType = 0, easingFunction = 0) {
      theComponent.createOrReplace(entity, {
        mode: {
          $case: "textureMove",
          textureMove: {
            start: start2,
            end,
            movementType
          }
        },
        duration,
        easingFunction,
        playing: true
      });
    },
    setMoveContinuous(entity, direction, speed, duration = 0) {
      theComponent.createOrReplace(entity, {
        mode: {
          $case: "moveContinuous",
          moveContinuous: {
            direction,
            speed
          }
        },
        duration,
        easingFunction: 0,
        playing: true
      });
    },
    setRotateContinuous(entity, direction, speed, duration = 0) {
      theComponent.createOrReplace(entity, {
        mode: {
          $case: "rotateContinuous",
          rotateContinuous: {
            direction,
            speed
          }
        },
        duration,
        easingFunction: 0,
        playing: true
      });
    },
    setTextureMoveContinuous(entity, direction, speed, movementType = 0, duration = 0) {
      theComponent.createOrReplace(entity, {
        mode: {
          $case: "textureMoveContinuous",
          textureMoveContinuous: {
            direction,
            speed,
            movementType
          }
        },
        duration,
        easingFunction: 0,
        playing: true
      });
    },
    setMoveRotateScale(entity, params) {
      assertMoveRotateScaleAxesStartEnd(params, "setMoveRotateScale");
      assertDuration(params.duration, "setMoveRotateScale");
      const {
        position,
        rotation,
        scale,
        duration,
        easingFunction = 0
        /* EasingFunction.EF_LINEAR */
      } = params;
      const moveRotateScale = {
        positionStart: position ? position.start : void 0,
        positionEnd: position ? position.end : void 0,
        rotationStart: rotation ? rotation.start : void 0,
        rotationEnd: rotation ? rotation.end : void 0,
        scaleStart: scale ? scale.start : void 0,
        scaleEnd: scale ? scale.end : void 0
      };
      theComponent.createOrReplace(entity, {
        mode: {
          $case: "moveRotateScale",
          moveRotateScale
        },
        duration,
        easingFunction,
        playing: true
      });
    }
  };
}

// node_modules/@dcl/ecs/dist/schemas/Array.js
var IArray = (type) => {
  return {
    serialize(value, builder) {
      builder.writeUint32(value.length);
      for (const item of value) {
        type.serialize(item, builder);
      }
    },
    deserialize(reader) {
      const newArray = [];
      const length2 = reader.readUint32();
      for (let index = 0; index < length2; index++) {
        newArray.push(type.deserialize(reader));
      }
      return newArray;
    },
    create() {
      return [];
    },
    jsonSchema: {
      type: "array",
      items: type.jsonSchema,
      serializationType: "array"
    }
  };
};

// node_modules/@dcl/ecs/dist/schemas/basic/Boolean.js
var Bool = {
  serialize(value, builder) {
    builder.writeInt8(value ? 1 : 0);
  },
  deserialize(reader) {
    return reader.readInt8() === 1;
  },
  create() {
    return false;
  },
  jsonSchema: {
    type: "boolean",
    serializationType: "boolean"
  }
};

// node_modules/@dcl/ecs/dist/schemas/basic/Integer.js
var Int64 = {
  serialize(value, builder) {
    builder.writeInt64(BigInt(value));
  },
  deserialize(reader) {
    return Number(reader.readInt64());
  },
  create() {
    return 0;
  },
  jsonSchema: {
    type: "integer",
    serializationType: "int64"
  }
};
var Int32 = {
  serialize(value, builder) {
    builder.writeInt32(value);
  },
  deserialize(reader) {
    return reader.readInt32();
  },
  create() {
    return 0;
  },
  jsonSchema: {
    type: "integer",
    serializationType: "int32"
  }
};
var Int16 = {
  serialize(value, builder) {
    builder.writeInt16(value);
  },
  deserialize(reader) {
    return reader.readInt16();
  },
  create() {
    return 0;
  },
  jsonSchema: {
    type: "integer",
    serializationType: "int16"
  }
};
var Int8 = {
  serialize(value, builder) {
    builder.writeInt8(value);
  },
  deserialize(reader) {
    return reader.readInt8();
  },
  create() {
    return 0;
  },
  jsonSchema: {
    type: "integer",
    serializationType: "int8"
  }
};

// node_modules/@dcl/ecs/dist/schemas/basic/String.js
var FlatString = {
  serialize(value, builder) {
    builder.writeUtf8String(value);
  },
  deserialize(reader) {
    return reader.readUtf8String();
  },
  create() {
    return "";
  },
  jsonSchema: {
    type: "string",
    serializationType: "utf8-string"
  }
};
var EcsString = FlatString;

// node_modules/@dcl/ecs/dist/schemas/basic/Enum.js
function validateMemberValuesAreNumbersAndInRangeInt32(enumValue) {
  const MIN_VALUE2 = -(2 ** 31), MAX_VALUE2 = 2 ** 31 - 1;
  let valueCount = 0, totalCount = 0;
  for (const key2 in enumValue) {
    if (typeof enumValue[key2] === "number") {
      if (enumValue[key2] > MAX_VALUE2 || enumValue[key2] < MIN_VALUE2) {
        throw new Error(`Enum member values must be numbers within the range of ${MIN_VALUE2} to ${MAX_VALUE2}.`);
      }
      valueCount++;
    }
    totalCount++;
  }
  if (totalCount !== valueCount * 2) {
    throw new Error("All enum member values must be of numeric type.");
  }
}
function validateMemberValuesAreStrings(enumValue) {
  for (const key2 in enumValue) {
    if (typeof enumValue[key2] !== "string") {
      throw new Error("All enum member values must be of string type.");
    }
  }
}
var IntEnumReflectionType = "enum-int";
var IntEnum = (enumObject, defaultValue) => {
  validateMemberValuesAreNumbersAndInRangeInt32(enumObject);
  return {
    serialize(value, builder) {
      Int32.serialize(value, builder);
    },
    deserialize(reader) {
      return Int32.deserialize(reader);
    },
    create() {
      return defaultValue;
    },
    jsonSchema: {
      // JSON-schema
      type: "integer",
      enum: Object.values(enumObject).filter((item) => Number.isInteger(item)),
      default: defaultValue,
      // @dcl/ecs Schema Spec
      serializationType: IntEnumReflectionType,
      enumObject
    }
  };
};
var StringEnumReflectionType = "enum-string";
var StringEnum = (enumObject, defaultValue) => {
  validateMemberValuesAreStrings(enumObject);
  return {
    serialize(value, builder) {
      FlatString.serialize(value, builder);
    },
    deserialize(reader) {
      return FlatString.deserialize(reader);
    },
    create() {
      return defaultValue;
    },
    jsonSchema: {
      // JSON-schema
      type: "string",
      enum: Object.values(enumObject),
      default: defaultValue,
      // @dcl/ecs Schema Spec
      serializationType: StringEnumReflectionType,
      enumObject
    }
  };
};

// node_modules/@dcl/ecs/dist/schemas/basic/Float.js
var Float32 = {
  serialize(value, builder) {
    builder.writeFloat32(value);
  },
  deserialize(reader) {
    return reader.readFloat32();
  },
  create() {
    return 0;
  },
  jsonSchema: {
    type: "number",
    serializationType: "float32"
  }
};
var Float64 = {
  serialize(value, builder) {
    builder.writeFloat64(value);
  },
  deserialize(reader) {
    return reader.readFloat64();
  },
  create() {
    return 0;
  },
  jsonSchema: {
    type: "number",
    serializationType: "float64"
  }
};

// node_modules/@dcl/ecs/dist/schemas/custom/Color3.js
var Color3Schema = {
  serialize(value, builder) {
    builder.writeFloat32(value.r);
    builder.writeFloat32(value.g);
    builder.writeFloat32(value.b);
  },
  deserialize(reader) {
    return {
      r: reader.readFloat32(),
      g: reader.readFloat32(),
      b: reader.readFloat32()
    };
  },
  create() {
    return { r: 0, g: 0, b: 0 };
  },
  jsonSchema: {
    type: "object",
    properties: {
      r: { type: "number" },
      g: { type: "number" },
      b: { type: "number" }
    },
    serializationType: "color3"
  }
};

// node_modules/@dcl/ecs/dist/schemas/custom/Color4.js
var Color4Schema = {
  serialize(value, builder) {
    builder.writeFloat32(value.r);
    builder.writeFloat32(value.g);
    builder.writeFloat32(value.b);
    builder.writeFloat32(value.a);
  },
  deserialize(reader) {
    return {
      r: reader.readFloat32(),
      g: reader.readFloat32(),
      b: reader.readFloat32(),
      a: reader.readFloat32()
    };
  },
  create() {
    return { r: 0, g: 0, b: 0, a: 0 };
  },
  jsonSchema: {
    type: "object",
    properties: {
      r: { type: "number" },
      g: { type: "number" },
      b: { type: "number" },
      a: { type: "number" }
    },
    serializationType: "color4"
  }
};

// node_modules/@dcl/ecs/dist/schemas/custom/Entity.js
var EntitySchema = {
  // Entity ids are uint32: the number and its version are packed into the top
  // and bottom halves, so anything past version 0x7fff has the high bit set.
  // Reading those back as signed produced a negative id that matched nothing.
  // The bytes are the same either way, so stored and in-flight data still reads.
  serialize(value, builder) {
    builder.writeUint32(value);
  },
  deserialize(reader) {
    return reader.readUint32();
  },
  create() {
    return 0;
  },
  jsonSchema: {
    type: "integer",
    serializationType: "entity"
  }
};

// node_modules/@dcl/ecs/dist/schemas/custom/Quaternion.js
var QuaternionSchema = {
  serialize(value, builder) {
    builder.writeFloat32(value.x);
    builder.writeFloat32(value.y);
    builder.writeFloat32(value.z);
    builder.writeFloat32(value.w);
  },
  deserialize(reader) {
    return {
      x: reader.readFloat32(),
      y: reader.readFloat32(),
      z: reader.readFloat32(),
      w: reader.readFloat32()
    };
  },
  create() {
    return { x: 0, y: 0, z: 0, w: 0 };
  },
  jsonSchema: {
    type: "object",
    properties: {
      x: { type: "number" },
      y: { type: "number" },
      z: { type: "number" },
      w: { type: "number" }
    },
    serializationType: "quaternion"
  }
};

// node_modules/@dcl/ecs/dist/schemas/custom/Vector3.js
var Vector3Schema = {
  serialize(value, builder) {
    builder.writeFloat32(value.x);
    builder.writeFloat32(value.y);
    builder.writeFloat32(value.z);
  },
  deserialize(reader) {
    return {
      x: reader.readFloat32(),
      y: reader.readFloat32(),
      z: reader.readFloat32()
    };
  },
  create() {
    return { x: 0, y: 0, z: 0 };
  },
  jsonSchema: {
    type: "object",
    properties: {
      x: { type: "number" },
      y: { type: "number" },
      z: { type: "number" },
      w: { type: "number" }
    },
    serializationType: "vector3"
  }
};

// node_modules/@dcl/ecs/dist/schemas/Map.js
var IMap = (spec, defaultValue) => {
  const specReflection = Object.keys(spec).reduce((specReflection2, currentKey) => {
    specReflection2[currentKey] = spec[currentKey].jsonSchema;
    return specReflection2;
  }, {});
  return {
    serialize(value, builder) {
      for (const key2 in spec) {
        spec[key2].serialize(value[key2], builder);
      }
    },
    deserialize(reader) {
      const newValue = {};
      for (const key2 in spec) {
        ;
        newValue[key2] = spec[key2].deserialize(reader);
      }
      return newValue;
    },
    create() {
      const newValue = {};
      for (const key2 in spec) {
        ;
        newValue[key2] = spec[key2].create();
      }
      return { ...newValue, ...defaultValue };
    },
    extend: (base) => {
      const newValue = {};
      for (const key2 in spec) {
        ;
        newValue[key2] = spec[key2].create();
      }
      return { ...newValue, ...defaultValue, ...base };
    },
    jsonSchema: {
      type: "object",
      properties: specReflection,
      serializationType: "map"
    }
  };
};

// node_modules/@dcl/ecs/dist/schemas/Optional.js
var IOptional = (spec) => {
  return {
    serialize(value, builder) {
      if (value !== void 0 && value !== null) {
        builder.writeInt8(1);
        spec.serialize(value, builder);
      } else {
        builder.writeInt8(0);
      }
    },
    deserialize(reader) {
      const exists = reader.readInt8();
      if (exists) {
        return spec.deserialize(reader);
      }
    },
    create() {
      return void 0;
    },
    jsonSchema: {
      type: spec.jsonSchema.type,
      serializationType: "optional",
      optionalJsonSchema: spec.jsonSchema
    }
  };
};

// node_modules/@dcl/ecs/dist/schemas/OneOf.js
var NO_CASE = 0;
var IOneOf = (specs) => {
  const specKeys = Object.keys(specs);
  const keyToIndex = specKeys.reduce((dict, key2, index) => {
    dict[key2] = index;
    return dict;
  }, {});
  const specReflection = specKeys.reduce((specReflection2, currentKey) => {
    specReflection2[currentKey] = specs[currentKey].jsonSchema;
    return specReflection2;
  }, {});
  return {
    serialize({ $case, value }, builder) {
      if ($case === void 0) {
        builder.writeUint8(NO_CASE);
        return;
      }
      const _value = keyToIndex[$case.toString()] + 1;
      builder.writeUint8(_value);
      specs[$case].serialize(value, builder);
    },
    deserialize(reader) {
      const caseIndex = reader.readInt8();
      if (caseIndex === NO_CASE) {
        return {};
      }
      const $case = specKeys[caseIndex - 1];
      const value = specs[$case].deserialize(reader);
      return { $case, value };
    },
    create() {
      return {};
    },
    jsonSchema: {
      type: "object",
      properties: specReflection,
      serializationType: "one-of"
    }
  };
};

// node_modules/@dcl/ecs/dist/schemas/buildSchema/utils.js
var isSchemaType = (value, types) => types.includes(value.serializationType);
var isOneOfJsonSchema = (type) => isSchemaType(type, ["one-of"]);
var getUnknownSchema = () => ({
  type: { type: "object", serializationType: "unknown" },
  value: void 0
});
var isCompoundType = (type) => isSchemaType(type, ["array", "map"]);
var getTypeAndValue = (properties, value, key2) => {
  const type = properties[key2];
  const valueKey = value[key2];
  if (isOneOfJsonSchema(type)) {
    const typedMapValue = valueKey;
    if (!typedMapValue.$case)
      return getUnknownSchema();
    const propType = type.properties[typedMapValue.$case];
    if (isCompoundType(propType))
      value[key2] = { [typedMapValue.$case]: typedMapValue.value };
    return { type: propType, value: typedMapValue.value };
  }
  return { type, value: valueKey };
};

// node_modules/@dcl/ecs/dist/schemas/buildSchema/index.js
var primitiveSchemas = {
  [Bool.jsonSchema.serializationType]: Bool,
  [EcsString.jsonSchema.serializationType]: EcsString,
  [Float32.jsonSchema.serializationType]: Float32,
  [Float64.jsonSchema.serializationType]: Float64,
  [Int8.jsonSchema.serializationType]: Int8,
  [Int16.jsonSchema.serializationType]: Int16,
  [Int32.jsonSchema.serializationType]: Int32,
  [Int64.jsonSchema.serializationType]: Int64,
  [Vector3Schema.jsonSchema.serializationType]: Vector3Schema,
  [QuaternionSchema.jsonSchema.serializationType]: QuaternionSchema,
  [Color3Schema.jsonSchema.serializationType]: Color3Schema,
  [Color4Schema.jsonSchema.serializationType]: Color4Schema,
  [EntitySchema.jsonSchema.serializationType]: EntitySchema
};
function jsonSchemaToSchema(jsonSchema) {
  if (primitiveSchemas[jsonSchema.serializationType]) {
    return primitiveSchemas[jsonSchema.serializationType];
  }
  if (jsonSchema.serializationType === "map") {
    const mapJsonSchema = jsonSchema;
    const spec = {};
    for (const key2 in mapJsonSchema.properties) {
      spec[key2] = jsonSchemaToSchema(mapJsonSchema.properties[key2]);
    }
    return IMap(spec);
  }
  if (jsonSchema.serializationType === "optional") {
    const withItemsJsonSchema = jsonSchema;
    return IOptional(jsonSchemaToSchema(withItemsJsonSchema.optionalJsonSchema));
  }
  if (jsonSchema.serializationType === "array") {
    const withItemsJsonSchema = jsonSchema;
    return IArray(jsonSchemaToSchema(withItemsJsonSchema.items));
  }
  if (jsonSchema.serializationType === "enum-int") {
    const enumJsonSchema = jsonSchema;
    return IntEnum(enumJsonSchema.enumObject, enumJsonSchema.default);
  }
  if (jsonSchema.serializationType === "enum-string") {
    const enumJsonSchema = jsonSchema;
    return StringEnum(enumJsonSchema.enumObject, enumJsonSchema.default);
  }
  if (jsonSchema.serializationType === "one-of") {
    const oneOfJsonSchema = jsonSchema;
    const spec = {};
    for (const key2 in oneOfJsonSchema.properties) {
      spec[key2] = jsonSchemaToSchema(oneOfJsonSchema.properties[key2]);
    }
    return IOneOf(spec);
  }
  throw new Error(`${jsonSchema.serializationType} is not supported as reverse schema generation.`);
}
function mutateValues(jsonSchema, value, mutateFn) {
  if (jsonSchema.serializationType === "map") {
    const { properties } = jsonSchema;
    const typedValue = value;
    for (const key2 in properties) {
      const { type, value: mapValue } = getTypeAndValue(properties, typedValue, key2);
      if (type.serializationType === "unknown")
        continue;
      if (isCompoundType(type)) {
        mutateValues(type, mapValue, mutateFn);
      } else {
        const newValue = mutateFn(mapValue, type);
        if (newValue.changed) {
          typedValue[key2] = newValue.value;
        }
      }
    }
  } else if (jsonSchema.serializationType === "array") {
    const { items } = jsonSchema;
    const arrayValue = value;
    for (let i = 0, n = arrayValue.length; i < n; i++) {
      const { type, value: value2 } = getTypeAndValue({ items }, { items: arrayValue[i] }, "items");
      if (isCompoundType(type)) {
        mutateValues(type, value2, mutateFn);
      } else {
        const newValue = mutateFn(value2, type);
        if (newValue.changed) {
          arrayValue[i] = newValue.value;
        }
      }
    }
  }
}

// node_modules/@dcl/ecs/dist/schemas/index.js
var Schemas2;
(function(Schemas3) {
  Schemas3.Boolean = Bool;
  Schemas3.String = EcsString;
  Schemas3.Float = Float32;
  Schemas3.Double = Float64;
  Schemas3.Byte = Int8;
  Schemas3.Short = Int16;
  Schemas3.Int = Int32;
  Schemas3.Int64 = Int64;
  Schemas3.Number = Float32;
  Schemas3.Vector3 = Vector3Schema;
  Schemas3.Quaternion = QuaternionSchema;
  Schemas3.Color3 = Color3Schema;
  Schemas3.Color4 = Color4Schema;
  Schemas3.Entity = EntitySchema;
  Schemas3.EnumNumber = IntEnum;
  Schemas3.EnumString = StringEnum;
  Schemas3.Array = IArray;
  Schemas3.Map = IMap;
  Schemas3.Optional = IOptional;
  Schemas3.OneOf = IOneOf;
  Schemas3.fromJson = jsonSchemaToSchema;
  Schemas3.mutateNestedValues = mutateValues;
})(Schemas2 || (Schemas2 = {}));

// node_modules/@dcl/ecs/dist/components/manual/Name.js
function defineNameComponent(engine6) {
  const Name3 = engine6.defineComponent("core-schema::Name", {
    value: Schemas2.String
  });
  return Name3;
}
var Name_default = defineNameComponent;

// node_modules/@dcl/ecs/dist/components/manual/NetworkEntity.js
function defineNetworkEntityComponent(engine6) {
  const EntityNetwork = engine6.defineComponent("core-schema::Network-Entity", {
    networkId: Schemas2.Int64,
    entityId: Schemas2.Entity
  });
  return EntityNetwork;
}
var NetworkEntity_default = defineNetworkEntityComponent;

// node_modules/@dcl/ecs/dist/components/manual/NetworkParent.js
function defineNetworkParentComponent(engine6) {
  const EntityNetwork = engine6.defineComponent("core-schema::Network-Parent", {
    networkId: Schemas2.Int64,
    entityId: Schemas2.Entity
  });
  return EntityNetwork;
}
var NetworkParent_default = defineNetworkParentComponent;

// node_modules/@dcl/ecs/dist/runtime/helpers/tree.js
function addVectors(v1, v2) {
  return {
    x: v1.x + v2.x,
    y: v1.y + v2.y,
    z: v1.z + v2.z
  };
}
function multiplyVectors(v1, v2) {
  return {
    x: v1.x * v2.x,
    y: v1.y * v2.y,
    z: v1.z * v2.z
  };
}
function multiplyQuaternions(q1, q2) {
  return {
    x: q1.w * q2.x + q1.x * q2.w + q1.y * q2.z - q1.z * q2.y,
    y: q1.w * q2.y - q1.x * q2.z + q1.y * q2.w + q1.z * q2.x,
    z: q1.w * q2.z + q1.x * q2.y - q1.y * q2.x + q1.z * q2.w,
    w: q1.w * q2.w - q1.x * q2.x - q1.y * q2.y - q1.z * q2.z
  };
}
function rotateVectorByQuaternion(v, q2) {
  const qx = q2.x, qy = q2.y, qz = q2.z, qw = q2.w;
  const ix = qw * v.x + qy * v.z - qz * v.y;
  const iy = qw * v.y + qz * v.x - qx * v.z;
  const iz = qw * v.z + qx * v.y - qy * v.x;
  const iw = -qx * v.x - qy * v.y - qz * v.z;
  return {
    x: ix * qw + iw * -qx + iy * -qz - iz * -qy,
    y: iy * qw + iw * -qy + iz * -qx - ix * -qz,
    z: iz * qw + iw * -qz + ix * -qy - iy * -qx
  };
}
var IDENTITY_POSITION = { x: 0, y: 0, z: 0 };
var IDENTITY_ROTATION = { x: 0, y: 0, z: 0, w: 1 };
var IDENTITY_SCALE = { x: 1, y: 1, z: 1 };
function computeAvatarAttachedWorldTransform(playerTransform, entityTransform) {
  if (!entityTransform) {
    return {
      position: { ...playerTransform.position },
      rotation: { ...playerTransform.rotation },
      scale: { ...IDENTITY_SCALE }
    };
  }
  const rotatedPosition = rotateVectorByQuaternion(entityTransform.position, playerTransform.rotation);
  return {
    position: addVectors(playerTransform.position, rotatedPosition),
    rotation: multiplyQuaternions(playerTransform.rotation, entityTransform.rotation),
    scale: entityTransform.scale
  };
}
function findPlayerTransform(Transform5, PlayerIdentityData2, localPlayerEntity, avatarId) {
  if (avatarId === void 0) {
    return Transform5.getOrNull(localPlayerEntity);
  }
  if (!PlayerIdentityData2) {
    return null;
  }
  for (const [playerEntity, identityData] of PlayerIdentityData2.iterator()) {
    if (identityData.address === avatarId) {
      return Transform5.getOrNull(playerEntity);
    }
  }
  return null;
}
function getWorldTransformInternal(Transform5, AvatarAttach2, PlayerIdentityData2, PlayerEntity, entity, visited = /* @__PURE__ */ new Set()) {
  const transform = Transform5.getOrNull(entity);
  const avatarAttach = AvatarAttach2?.getOrNull(entity);
  if (avatarAttach) {
    const playerTransform = findPlayerTransform(Transform5, PlayerIdentityData2, PlayerEntity, avatarAttach.avatarId);
    if (playerTransform) {
      return computeAvatarAttachedWorldTransform(playerTransform, transform);
    }
  }
  if (!transform) {
    return {
      position: { ...IDENTITY_POSITION },
      rotation: { ...IDENTITY_ROTATION },
      scale: { ...IDENTITY_SCALE }
    };
  }
  if (!transform.parent) {
    return {
      position: { ...transform.position },
      rotation: { ...transform.rotation },
      scale: { ...transform.scale }
    };
  }
  visited.add(entity);
  if (visited.has(transform.parent)) {
    throw new Error(`Circular dependency detected in entity hierarchy: entity ${entity} has ancestor ${transform.parent} which creates a cycle`);
  }
  const parentWorld = getWorldTransformInternal(Transform5, AvatarAttach2, PlayerIdentityData2, PlayerEntity, transform.parent, visited);
  const worldScale = multiplyVectors(parentWorld.scale, transform.scale);
  const worldRotation = multiplyQuaternions(parentWorld.rotation, transform.rotation);
  const scaledPosition = multiplyVectors(transform.position, parentWorld.scale);
  const rotatedPosition = rotateVectorByQuaternion(scaledPosition, parentWorld.rotation);
  const worldPosition = addVectors(parentWorld.position, rotatedPosition);
  return {
    position: worldPosition,
    rotation: worldRotation,
    scale: worldScale
  };
}
function* emptyEntityGenerator() {
}
function* genEntityTree(root, childrenByParent) {
  const visited = /* @__PURE__ */ new Set([root]);
  const stack = [
    { entity: root, children: childrenByParent.get(root), index: 0 }
  ];
  while (stack.length > 0) {
    const frame = stack[stack.length - 1];
    const { children } = frame;
    if (children && frame.index < children.length) {
      const child = children[frame.index++];
      if (!visited.has(child)) {
        visited.add(child);
        stack.push({ entity: child, children: childrenByParent.get(child), index: 0 });
      }
    } else {
      stack.pop();
      yield frame.entity;
    }
  }
}
function getComponentEntityTree(engine6, entity, component) {
  let hasRoot = false;
  const childrenByParent = /* @__PURE__ */ new Map();
  for (const [ent, value] of engine6.getEntitiesWith(component)) {
    if (ent === entity) {
      hasRoot = true;
    }
    const parent = value?.parent;
    if (parent !== void 0 && parent !== null) {
      let children = childrenByParent.get(parent);
      if (!children) {
        children = [];
        childrenByParent.set(parent, children);
      }
      children.push(ent);
    }
  }
  if (!hasRoot) {
    return emptyEntityGenerator();
  }
  return genEntityTree(entity, childrenByParent);
}
function removeNetworkEntityChildrens(engine6, parent) {
  const NetworkParent2 = NetworkParent(engine6);
  const NetworkEntity2 = NetworkEntity(engine6);
  const childrenByNetworkParent = /* @__PURE__ */ new Map();
  for (const [entity, networkParent] of engine6.getEntitiesWith(NetworkParent2)) {
    let byEntity = childrenByNetworkParent.get(networkParent.networkId);
    if (!byEntity) {
      byEntity = /* @__PURE__ */ new Map();
      childrenByNetworkParent.set(networkParent.networkId, byEntity);
    }
    let children = byEntity.get(networkParent.entityId);
    if (!children) {
      children = [];
      byEntity.set(networkParent.entityId, children);
    }
    children.push(entity);
  }
  const visited = /* @__PURE__ */ new Set();
  const stack = [parent];
  while (stack.length > 0) {
    const current = stack.pop();
    if (visited.has(current))
      continue;
    visited.add(current);
    engine6.removeEntity(current);
    const network = NetworkEntity2.getOrNull(current);
    if (!network)
      continue;
    const children = childrenByNetworkParent.get(network.networkId)?.get(network.entityId);
    if (children) {
      for (let i = children.length - 1; i >= 0; i--) {
        const child = children[i];
        if (!visited.has(child)) {
          stack.push(child);
        }
      }
    }
  }
}
function removeEntityWithChildren(engine6, entity) {
  const Transform5 = Transform3(engine6);
  const NetworkEntity2 = NetworkEntity(engine6);
  if (NetworkEntity2.has(entity)) {
    return removeNetworkEntityChildrens(engine6, entity);
  }
  for (const ent of getComponentEntityTree(engine6, entity, Transform5)) {
    engine6.removeEntity(ent);
  }
}
function getWorldTransform(engine6, entity) {
  const Transform5 = Transform3(engine6);
  const AvatarAttach2 = AvatarAttach(engine6);
  const PlayerIdentityData2 = PlayerIdentityData(engine6);
  return getWorldTransformInternal(Transform5, AvatarAttach2, PlayerIdentityData2, engine6.PlayerEntity, entity);
}
function getWorldRotation(engine6, entity) {
  return getWorldTransform(engine6, entity).rotation;
}

// node_modules/@dcl/ecs/dist/components/manual/Transform.js
var TRANSFORM_LENGTH = 44;
var TransformSchema = {
  serialize(value, builder) {
    const ptr = builder.incrementWriteOffset(TRANSFORM_LENGTH);
    builder.setFloat32(ptr, value.position.x);
    builder.setFloat32(ptr + 4, value.position.y);
    builder.setFloat32(ptr + 8, value.position.z);
    builder.setFloat32(ptr + 12, value.rotation.x);
    builder.setFloat32(ptr + 16, value.rotation.y);
    builder.setFloat32(ptr + 20, value.rotation.z);
    builder.setFloat32(ptr + 24, value.rotation.w);
    builder.setFloat32(ptr + 28, value.scale.x);
    builder.setFloat32(ptr + 32, value.scale.y);
    builder.setFloat32(ptr + 36, value.scale.z);
    builder.setUint32(ptr + 40, value.parent || 0);
  },
  deserialize(reader) {
    const ptr = reader.incrementReadOffset(TRANSFORM_LENGTH);
    return {
      position: {
        x: reader.getFloat32(ptr),
        y: reader.getFloat32(ptr + 4),
        z: reader.getFloat32(ptr + 8)
      },
      rotation: {
        x: reader.getFloat32(ptr + 12),
        y: reader.getFloat32(ptr + 16),
        z: reader.getFloat32(ptr + 20),
        w: reader.getFloat32(ptr + 24)
      },
      scale: {
        x: reader.getFloat32(ptr + 28),
        y: reader.getFloat32(ptr + 32),
        z: reader.getFloat32(ptr + 36)
      },
      parent: reader.getUint32(ptr + 40)
    };
  },
  create() {
    return {
      position: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
      rotation: { x: 0, y: 0, z: 0, w: 1 },
      parent: 0
    };
  },
  extend(value) {
    return {
      position: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
      rotation: { x: 0, y: 0, z: 0, w: 1 },
      parent: 0,
      ...value
    };
  },
  jsonSchema: {
    type: "object",
    properties: {
      position: {
        type: "object",
        properties: {
          x: { type: "number" },
          y: { type: "number" },
          z: { type: "number" }
        }
      },
      scale: {
        type: "object",
        properties: {
          x: { type: "number" },
          y: { type: "number" },
          z: { type: "number" }
        }
      },
      rotation: {
        type: "object",
        properties: {
          x: { type: "number" },
          y: { type: "number" },
          z: { type: "number" },
          w: { type: "number" }
        }
      },
      parent: { type: "integer" }
    },
    serializationType: "transform"
  }
};
function defineTransformComponent(engine6) {
  const transformDef = engine6.defineComponentFromSchema("core::Transform", TransformSchema);
  return {
    ...transformDef,
    create(entity, val) {
      return transformDef.create(entity, TransformSchema.extend(val));
    },
    createOrReplace(entity, val) {
      return transformDef.createOrReplace(entity, TransformSchema.extend(val));
    },
    localToWorldDirection(entity, localDirection) {
      const worldRotation = getWorldRotation(engine6, entity);
      return rotateVectorByQuaternion(localDirection, worldRotation);
    }
  };
}

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/common/media_state.gen.js
var MediaState;
(function(MediaState2) {
  MediaState2[MediaState2["MS_NONE"] = 0] = "MS_NONE";
  MediaState2[MediaState2["MS_ERROR"] = 1] = "MS_ERROR";
  MediaState2[MediaState2["MS_LOADING"] = 2] = "MS_LOADING";
  MediaState2[MediaState2["MS_READY"] = 3] = "MS_READY";
  MediaState2[MediaState2["MS_PLAYING"] = 4] = "MS_PLAYING";
  MediaState2[MediaState2["MS_BUFFERING"] = 5] = "MS_BUFFERING";
  MediaState2[MediaState2["MS_SEEKING"] = 6] = "MS_SEEKING";
  MediaState2[MediaState2["MS_PAUSED"] = 7] = "MS_PAUSED";
})(MediaState || (MediaState = {}));

// node_modules/@dcl/ecs/dist/components/manual/Tags.js
function defineTagsComponent(engine6) {
  const Tags3 = engine6.defineComponent("core-schema::Tags", {
    tags: Schemas2.Array(Schemas2.String)
  });
  return {
    ...Tags3,
    add(entity, tagName) {
      const tagsComponent = Tags3.getMutableOrNull(entity);
      if (tagsComponent) {
        tagsComponent.tags.push(tagName);
      } else {
        Tags3.createOrReplace(entity, { tags: [tagName] });
      }
      return true;
    },
    remove(entity, tagName) {
      const tagsComponent = Tags3.getMutableOrNull(entity);
      if (!tagsComponent || !tagsComponent.tags)
        return false;
      const newTags = tagsComponent.tags.filter((tag) => tag !== tagName);
      if (newTags.length === tagsComponent.tags.length)
        return false;
      tagsComponent.tags = newTags;
      return true;
    }
  };
}
var Tags_default = defineTagsComponent;

// node_modules/@dcl/ecs/dist/components/index.js
var Transform3 = (engine6) => defineTransformComponent(engine6);
var MeshCollider3 = (engine6) => defineMeshColliderComponent(engine6);
var AvatarShape2 = (engine6) => defineAvatarShapeComponent(engine6);
var AvatarEquippedData2 = (engine6) => defineAvatarEquippedDataComponent(engine6);
var Tween4 = (engine6) => defineTweenComponent(engine6);
var Name = (engine6) => Name_default(engine6);
var Tags = (engine6) => Tags_default(engine6);
var NetworkEntity = (engine6) => NetworkEntity_default(engine6);
var NetworkParent = (engine6) => NetworkParent_default(engine6);

// node_modules/@dcl/ecs/dist/components/generated/component-names.gen.js
var coreComponentMappings = {
  "core::Transform": 1,
  "core::Animator": 1042,
  "core::AssetLoad": 1213,
  "core::AssetLoadLoadingState": 1214,
  "core::AudioAnalysis": 1212,
  "core::AudioEvent": 1105,
  "core::AudioSource": 1020,
  "core::AudioStream": 1021,
  "core::AvatarAttach": 1073,
  "core::AvatarBase": 1087,
  "core::AvatarEmoteCommand": 1088,
  "core::AvatarEquippedData": 1091,
  "core::AvatarLocomotionSettings": 1211,
  "core::AvatarModifierArea": 1070,
  "core::AvatarMovement": 1501,
  "core::AvatarMovementInfo": 1500,
  "core::AvatarNametag": 1221,
  "core::AvatarShape": 1080,
  "core::Billboard": 1090,
  "core::CameraLayer": 1503,
  "core::CameraLayers": 1208,
  "core::CameraMode": 1072,
  "core::CameraModeArea": 1071,
  "core::EngineInfo": 1048,
  "core::EnvironmentFog": 1225,
  "core::ExplorerConfiguration": 1505,
  "core::ExplorerItemPurchaseResult": 1222,
  "core::ExplorerUiEventsResult": 1220,
  "core::GlobalLight": 1206,
  "core::GltfContainer": 1041,
  "core::GltfContainerLoadingState": 1049,
  "core::GltfNode": 1200,
  "core::GltfNodeModifiers": 1099,
  "core::GltfNodeState": 1201,
  "core::InputModifier": 1078,
  "core::LightSource": 1079,
  "core::MainCamera": 1075,
  "core::MapPin": 1097,
  "core::Material": 1017,
  "core::MeshCollider": 1019,
  "core::MeshRenderer": 1018,
  "core::NftShape": 1040,
  "core::ParticleSystem": 1217,
  "core::PhysicsCombinedForce": 1216,
  "core::PhysicsCombinedImpulse": 1215,
  "core::PlayerIdentityData": 1089,
  "core::PointerEvents": 1062,
  "core::PointerEventsResult": 1063,
  "core::PointerLock": 1074,
  "core::PrimaryPointerInfo": 1209,
  "core::Raycast": 1067,
  "core::RaycastResult": 1068,
  "core::RealmInfo": 1106,
  "core::Skybox": 1223,
  "core::SkyboxTime": 1210,
  "core::Sun": 1224,
  "core::TextShape": 1030,
  "core::TextureCamera": 1207,
  "core::TouchScreenControls": 1218,
  "core::TriggerArea": 1060,
  "core::TriggerAreaResult": 1061,
  "core::Tween": 1102,
  "core::TweenSequence": 1104,
  "core::TweenState": 1103,
  "core::UiBackground": 1053,
  "core::UiCanvas": 1203,
  "core::UiCanvasInformation": 1054,
  "core::UiDropdown": 1094,
  "core::UiDropdownResult": 1096,
  "core::UiInput": 1093,
  "core::UiInputBinding": 1219,
  "core::UiInputResult": 1095,
  "core::UiLayoutFeedback": 1504,
  "core::UiScrollResult": 1202,
  "core::UiText": 1052,
  "core::UiTransform": 1050,
  "core::VideoEvent": 1044,
  "core::VideoPlayer": 1043,
  "core::VirtualCamera": 1076,
  "core::VisibilityComponent": 1081
};

// node_modules/@dcl/ecs/dist/components/component-number.js
var utf8 = __toESM(require_utf8());

// node_modules/@dcl/ecs/dist/runtime/crc.js
var CRC_TABLE = new Int32Array([
  0,
  1996959894,
  3993919788,
  2567524794,
  124634137,
  1886057615,
  3915621685,
  2657392035,
  249268274,
  2044508324,
  3772115230,
  2547177864,
  162941995,
  2125561021,
  3887607047,
  2428444049,
  498536548,
  1789927666,
  4089016648,
  2227061214,
  450548861,
  1843258603,
  4107580753,
  2211677639,
  325883990,
  1684777152,
  4251122042,
  2321926636,
  335633487,
  1661365465,
  4195302755,
  2366115317,
  997073096,
  1281953886,
  3579855332,
  2724688242,
  1006888145,
  1258607687,
  3524101629,
  2768942443,
  901097722,
  1119000684,
  3686517206,
  2898065728,
  853044451,
  1172266101,
  3705015759,
  2882616665,
  651767980,
  1373503546,
  3369554304,
  3218104598,
  565507253,
  1454621731,
  3485111705,
  3099436303,
  671266974,
  1594198024,
  3322730930,
  2970347812,
  795835527,
  1483230225,
  3244367275,
  3060149565,
  1994146192,
  31158534,
  2563907772,
  4023717930,
  1907459465,
  112637215,
  2680153253,
  3904427059,
  2013776290,
  251722036,
  2517215374,
  3775830040,
  2137656763,
  141376813,
  2439277719,
  3865271297,
  1802195444,
  476864866,
  2238001368,
  4066508878,
  1812370925,
  453092731,
  2181625025,
  4111451223,
  1706088902,
  314042704,
  2344532202,
  4240017532,
  1658658271,
  366619977,
  2362670323,
  4224994405,
  1303535960,
  984961486,
  2747007092,
  3569037538,
  1256170817,
  1037604311,
  2765210733,
  3554079995,
  1131014506,
  879679996,
  2909243462,
  3663771856,
  1141124467,
  855842277,
  2852801631,
  3708648649,
  1342533948,
  654459306,
  3188396048,
  3373015174,
  1466479909,
  544179635,
  3110523913,
  3462522015,
  1591671054,
  702138776,
  2966460450,
  3352799412,
  1504918807,
  783551873,
  3082640443,
  3233442989,
  3988292384,
  2596254646,
  62317068,
  1957810842,
  3939845945,
  2647816111,
  81470997,
  1943803523,
  3814918930,
  2489596804,
  225274430,
  2053790376,
  3826175755,
  2466906013,
  167816743,
  2097651377,
  4027552580,
  2265490386,
  503444072,
  1762050814,
  4150417245,
  2154129355,
  426522225,
  1852507879,
  4275313526,
  2312317920,
  282753626,
  1742555852,
  4189708143,
  2394877945,
  397917763,
  1622183637,
  3604390888,
  2714866558,
  953729732,
  1340076626,
  3518719985,
  2797360999,
  1068828381,
  1219638859,
  3624741850,
  2936675148,
  906185462,
  1090812512,
  3747672003,
  2825379669,
  829329135,
  1181335161,
  3412177804,
  3160834842,
  628085408,
  1382605366,
  3423369109,
  3138078467,
  570562233,
  1426400815,
  3317316542,
  2998733608,
  733239954,
  1555261956,
  3268935591,
  3050360625,
  752459403,
  1541320221,
  2607071920,
  3965973030,
  1969922972,
  40735498,
  2617837225,
  3943577151,
  1913087877,
  83908371,
  2512341634,
  3803740692,
  2075208622,
  213261112,
  2463272603,
  3855990285,
  2094854071,
  198958881,
  2262029012,
  4057260610,
  1759359992,
  534414190,
  2176718541,
  4139329115,
  1873836001,
  414664567,
  2282248934,
  4279200368,
  1711684554,
  285281116,
  2405801727,
  4167216745,
  1634467795,
  376229701,
  2685067896,
  3608007406,
  1308918612,
  956543938,
  2808555105,
  3495958263,
  1231636301,
  1047427035,
  2932959818,
  3654703836,
  1088359270,
  936918e3,
  2847714899,
  3736837829,
  1202900863,
  817233897,
  3183342108,
  3401237130,
  1404277552,
  615818150,
  3134207493,
  3453421203,
  1423857449,
  601450431,
  3009837614,
  3294710456,
  1567103746,
  711928724,
  3020668471,
  3272380065,
  1510334235,
  755167117
]);
function _crc32(buf, previous) {
  let crc = ~~previous ^ -1;
  for (let n = 0; n < buf.length; n++) {
    crc = CRC_TABLE[(crc ^ buf[n]) & 255] ^ crc >>> 8;
  }
  return crc ^ -1;
}
function unsignedCRC32(data, prev = 0) {
  return _crc32(data, prev) >>> 0;
}

// node_modules/@dcl/ecs/dist/components/component-number.js
var MAX_STATIC_COMPONENT = 1 << 11;
var numbersOfNames = /* @__PURE__ */ new Map();
function componentNumberFromName(componentName) {
  if (coreComponentMappings[componentName])
    return coreComponentMappings[componentName];
  let componentNumber = numbersOfNames.get(componentName);
  if (componentNumber === void 0) {
    const bytes = new Uint8Array(128);
    utf8.write(componentName, bytes, 0);
    componentNumber = (unsignedCRC32(bytes) + MAX_STATIC_COMPONENT & 4294967295) >>> 0;
    numbersOfNames.set(componentName, componentNumber);
  }
  return componentNumber;
}

// node_modules/@dcl/ecs/dist/runtime/invariant.js
var __DEV__ = typeof DEBUG === "boolean" && DEBUG || typeof process === "object" && (process.env?.NODE_ENV !== "production" || process.env?.NODE_ENV === "development") || false;
function checkNotThenable(t, error) {
  if (__DEV__) {
    if (t && typeof t === "object" && typeof t.then === "function") {
      throw new Error(error);
    }
  }
  return t;
}

// node_modules/@dcl/ecs/dist/systems/crdt/gset.js
function createVersionGSet() {
  const lastVersion = /* @__PURE__ */ new Map();
  return {
    /**
     *
     * @param number
     * @param version
     * @returns
     */
    addTo(number, version) {
      if (version < 0) {
        return false;
      }
      const currentValue = lastVersion.get(number);
      if (currentValue !== void 0 && currentValue >= version) {
        return true;
      }
      lastVersion.set(number, version);
      return true;
    },
    /**
     * @returns the set with [number, version] of each value
     */
    has(n, v) {
      const currentValue = lastVersion.get(n);
      if (currentValue !== void 0 && currentValue >= v) {
        return true;
      }
      return false;
    },
    /**
     * Warning: this function returns the reference to the internal map,
     *  if you need to mutate some value, make a copy.
     * For optimization purpose the copy isn't made here.
     *
     * @returns the map of number to version
     */
    getMap() {
      return lastVersion;
    }
  };
}

// node_modules/@dcl/ecs/dist/engine/entity.js
var MAX_U16 = 65535;
var MASK_UPPER_16_ON_32 = 4294901760;
var AMOUNT_VERSION_AVAILABLE = MAX_U16 + 1;
var MAX_ENTITY_NUMBER = MAX_U16;
var RESERVED_STATIC_ENTITIES = 512;
var EntityUtils;
(function(EntityUtils2) {
  function fromEntityId(entityId) {
    return [(entityId & MAX_U16) >>> 0, ((entityId & MASK_UPPER_16_ON_32) >> 16 & MAX_U16) >>> 0];
  }
  EntityUtils2.fromEntityId = fromEntityId;
  function toEntityId(entityNumber, entityVersion) {
    return (entityNumber & MAX_U16 | (entityVersion & MAX_U16) << 16) >>> 0;
  }
  EntityUtils2.toEntityId = toEntityId;
})(EntityUtils || (EntityUtils = {}));
var EntityState;
(function(EntityState2) {
  EntityState2[EntityState2["Unknown"] = 0] = "Unknown";
  EntityState2[EntityState2["UsedEntity"] = 1] = "UsedEntity";
  EntityState2[EntityState2["Removed"] = 2] = "Removed";
  EntityState2[EntityState2["Reserved"] = 3] = "Reserved";
})(EntityState || (EntityState = {}));
function isReservedEntity(entity, reservedStaticEntities) {
  return (entity & MAX_U16) < reservedStaticEntities;
}
function createEntityContainer(opts) {
  const reservedStaticEntities = opts?.reservedStaticEntities ?? RESERVED_STATIC_ENTITIES;
  const maxCompositeEntity = typeof DCL_MAX_COMPOSITE_ENTITY !== "undefined" ? DCL_MAX_COMPOSITE_ENTITY : 0;
  let entityCounter = Math.max(reservedStaticEntities, maxCompositeEntity > 0 ? maxCompositeEntity + 1 : 0);
  const usedEntities = /* @__PURE__ */ new Set();
  let toRemoveEntities = [];
  const removedEntities = createVersionGSet();
  function generateNewEntity() {
    if (entityCounter > MAX_ENTITY_NUMBER - 1) {
      throw new Error(`It fails trying to generate an entity out of range ${MAX_ENTITY_NUMBER}.`);
    }
    const entityNumber = entityCounter++;
    const entityVersion = removedEntities.getMap().has(entityNumber) ? removedEntities.getMap().get(entityNumber) + 1 : 0;
    const entity = EntityUtils.toEntityId(entityNumber, entityVersion);
    if (usedEntities.has(entity)) {
      return generateNewEntity();
    }
    usedEntities.add(entity);
    return entity;
  }
  function generateEntity() {
    const usedSize = usedEntities.size;
    if (usedSize + reservedStaticEntities >= entityCounter) {
      return generateNewEntity();
    }
    for (const [number, version] of removedEntities.getMap()) {
      if (number >= reservedStaticEntities && version < MAX_U16) {
        const entity = EntityUtils.toEntityId(number, version + 1);
        if (!usedEntities.has(entity) && !toRemoveEntities.includes(entity)) {
          usedEntities.add(entity);
          return entity;
        }
      }
    }
    return generateNewEntity();
  }
  function removeEntity(entity) {
    if (isReservedEntity(entity, reservedStaticEntities))
      return false;
    if (usedEntities.has(entity)) {
      usedEntities.delete(entity);
      toRemoveEntities.push(entity);
    } else {
      updateRemovedEntity(entity);
    }
    return true;
  }
  function releaseRemovedEntities() {
    const arr = toRemoveEntities;
    if (arr.length) {
      toRemoveEntities = [];
      for (const entity of arr) {
        const [n, v] = EntityUtils.fromEntityId(entity);
        removedEntities.addTo(n, v);
      }
    }
    return arr;
  }
  function updateRemovedEntity(entity) {
    if (isReservedEntity(entity, reservedStaticEntities))
      return false;
    const [n, v] = EntityUtils.fromEntityId(entity);
    removedEntities.addTo(n, v);
    for (let i = 0; i <= v; i++) {
      usedEntities.delete(EntityUtils.toEntityId(n, i));
    }
    return true;
  }
  function updateUsedEntity(entity) {
    if (isReservedEntity(entity, reservedStaticEntities))
      return false;
    const [n, v] = EntityUtils.fromEntityId(entity);
    if (removedEntities.has(n, v))
      return false;
    if (v > 0) {
      for (let i = 0; i <= v - 1; i++) {
        usedEntities.delete(EntityUtils.toEntityId(n, i));
      }
      removedEntities.addTo(n, v - 1);
    }
    usedEntities.add(entity);
    return true;
  }
  function getEntityState(entity) {
    if (isReservedEntity(entity, reservedStaticEntities)) {
      return EntityState.Reserved;
    }
    const [n, v] = EntityUtils.fromEntityId(entity);
    if (usedEntities.has(entity)) {
      return EntityState.UsedEntity;
    }
    const removedVersion = removedEntities.getMap().get(n);
    if (removedVersion !== void 0 && removedVersion >= v) {
      return EntityState.Removed;
    }
    return EntityState.Unknown;
  }
  return {
    generateEntity,
    removeEntity,
    getExistingEntities() {
      return new Set(usedEntities);
    },
    getEntityState,
    releaseRemovedEntities,
    updateRemovedEntity,
    updateUsedEntity
  };
}

// node_modules/@dcl/ecs/dist/serialization/ByteBuffer/index.js
var utf82 = __toESM(require_utf8());
var __classPrivateFieldGet = function(receiver, state, kind, f) {
  if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a getter");
  if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot read private member from an object whose class did not declare it");
  return kind === "m" ? f : kind === "a" ? f.call(receiver) : f ? f.value : state.get(receiver);
};
var _ReadWriteByteBuffer_instances;
var _ReadWriteByteBuffer_woAdd;
var _ReadWriteByteBuffer_roAdd;
function getNextSize(currentSize, intendedSize) {
  const minNewSize = Math.max(currentSize, intendedSize) + 1024;
  return Math.ceil(minNewSize / 1024) * 1024;
}
var defaultInitialCapacity = 10240;
var ReadWriteByteBuffer = class {
  /**
   * @param buffer - The initial buffer, provide a buffer if you need to set "initial capacity"
   * @param readingOffset - Set the cursor where begins to read. Default 0
   * @param writingOffset - Set the cursor to not start writing from the begin of it. Defaults to the buffer size
   */
  constructor(buffer2, readingOffset, writingOffset) {
    _ReadWriteByteBuffer_instances.add(this);
    this._buffer = buffer2 || new Uint8Array(defaultInitialCapacity);
    this.view = new DataView(this._buffer.buffer, this._buffer.byteOffset, this._buffer.byteLength);
    this.woffset = writingOffset ?? (buffer2 ? this._buffer.length : null) ?? 0;
    this.roffset = readingOffset ?? 0;
  }
  buffer() {
    return this._buffer;
  }
  bufferLength() {
    return this._buffer.length;
  }
  resetBuffer() {
    this.roffset = 0;
    this.woffset = 0;
  }
  currentReadOffset() {
    return this.roffset;
  }
  currentWriteOffset() {
    return this.woffset;
  }
  incrementReadOffset(amount) {
    return __classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_roAdd).call(this, amount);
  }
  remainingBytes() {
    return this.woffset - this.roffset;
  }
  readFloat32() {
    return this.view.getFloat32(__classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_roAdd).call(this, 4), true);
  }
  readFloat64() {
    return this.view.getFloat64(__classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_roAdd).call(this, 8), true);
  }
  readInt8() {
    return this.view.getInt8(__classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_roAdd).call(this, 1));
  }
  readInt16() {
    return this.view.getInt16(__classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_roAdd).call(this, 2), true);
  }
  readInt32() {
    return this.view.getInt32(__classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_roAdd).call(this, 4), true);
  }
  readInt64() {
    return this.view.getBigInt64(__classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_roAdd).call(this, 8), true);
  }
  readUint8() {
    return this.view.getUint8(__classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_roAdd).call(this, 1));
  }
  readUint16() {
    return this.view.getUint16(__classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_roAdd).call(this, 2), true);
  }
  readUint32() {
    return this.view.getUint32(__classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_roAdd).call(this, 4), true);
  }
  readUint64() {
    return this.view.getBigUint64(__classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_roAdd).call(this, 8), true);
  }
  readBuffer() {
    const length2 = this.view.getUint32(__classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_roAdd).call(this, 4), true);
    return this._buffer.subarray(__classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_roAdd).call(this, length2), __classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_roAdd).call(this, 0));
  }
  readUtf8String() {
    const length2 = this.view.getUint32(__classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_roAdd).call(this, 4), true);
    return utf82.read(this._buffer, __classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_roAdd).call(this, length2), __classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_roAdd).call(this, 0));
  }
  incrementWriteOffset(amount) {
    return __classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_woAdd).call(this, amount);
  }
  toBinary() {
    return this._buffer.subarray(0, this.woffset);
  }
  toCopiedBinary() {
    return new Uint8Array(this.toBinary());
  }
  writeBuffer(value, writeLength = true) {
    if (writeLength) {
      this.writeUint32(value.byteLength);
    }
    const o = __classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_woAdd).call(this, value.byteLength);
    this._buffer.set(value, o);
  }
  writeUtf8String(value, writeLength = true) {
    const byteLength = utf82.length(value);
    if (writeLength) {
      this.writeUint32(byteLength);
    }
    const o = __classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_woAdd).call(this, byteLength);
    utf82.write(value, this._buffer, o);
  }
  writeFloat32(value) {
    const o = __classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_woAdd).call(this, 4);
    this.view.setFloat32(o, value, true);
  }
  writeFloat64(value) {
    const o = __classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_woAdd).call(this, 8);
    this.view.setFloat64(o, value, true);
  }
  writeInt8(value) {
    const o = __classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_woAdd).call(this, 1);
    this.view.setInt8(o, value);
  }
  writeInt16(value) {
    const o = __classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_woAdd).call(this, 2);
    this.view.setInt16(o, value, true);
  }
  writeInt32(value) {
    const o = __classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_woAdd).call(this, 4);
    this.view.setInt32(o, value, true);
  }
  writeInt64(value) {
    const o = __classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_woAdd).call(this, 8);
    this.view.setBigInt64(o, value, true);
  }
  writeUint8(value) {
    const o = __classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_woAdd).call(this, 1);
    this.view.setUint8(o, value);
  }
  writeUint16(value) {
    const o = __classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_woAdd).call(this, 2);
    this.view.setUint16(o, value, true);
  }
  writeUint32(value) {
    const o = __classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_woAdd).call(this, 4);
    this.view.setUint32(o, value, true);
  }
  writeUint64(value) {
    const o = __classPrivateFieldGet(this, _ReadWriteByteBuffer_instances, "m", _ReadWriteByteBuffer_woAdd).call(this, 8);
    this.view.setBigUint64(o, value, true);
  }
  // DataView Proxy
  getFloat32(offset) {
    return this.view.getFloat32(offset, true);
  }
  getFloat64(offset) {
    return this.view.getFloat64(offset, true);
  }
  getInt8(offset) {
    return this.view.getInt8(offset);
  }
  getInt16(offset) {
    return this.view.getInt16(offset, true);
  }
  getInt32(offset) {
    return this.view.getInt32(offset, true);
  }
  getInt64(offset) {
    return this.view.getBigInt64(offset, true);
  }
  getUint8(offset) {
    return this.view.getUint8(offset);
  }
  getUint16(offset) {
    return this.view.getUint16(offset, true);
  }
  getUint32(offset) {
    return this.view.getUint32(offset, true);
  }
  getUint64(offset) {
    return this.view.getBigUint64(offset, true);
  }
  setFloat32(offset, value) {
    this.view.setFloat32(offset, value, true);
  }
  setFloat64(offset, value) {
    this.view.setFloat64(offset, value, true);
  }
  setInt8(offset, value) {
    this.view.setInt8(offset, value);
  }
  setInt16(offset, value) {
    this.view.setInt16(offset, value, true);
  }
  setInt32(offset, value) {
    this.view.setInt32(offset, value, true);
  }
  setInt64(offset, value) {
    this.view.setBigInt64(offset, value, true);
  }
  setUint8(offset, value) {
    this.view.setUint8(offset, value);
  }
  setUint16(offset, value) {
    this.view.setUint16(offset, value, true);
  }
  setUint32(offset, value) {
    this.view.setUint32(offset, value, true);
  }
  setUint64(offset, value) {
    this.view.setBigUint64(offset, value, true);
  }
};
_ReadWriteByteBuffer_instances = /* @__PURE__ */ new WeakSet(), _ReadWriteByteBuffer_woAdd = function _ReadWriteByteBuffer_woAdd2(amount) {
  if (this.woffset + amount > this._buffer.byteLength) {
    const newsize = getNextSize(this._buffer.byteLength, this.woffset + amount);
    const newBuffer = new Uint8Array(newsize);
    newBuffer.set(this._buffer);
    this._buffer = newBuffer;
    this.view = new DataView(this._buffer.buffer, this._buffer.byteOffset, this._buffer.byteLength);
  }
  this.woffset += amount;
  return this.woffset - amount;
}, _ReadWriteByteBuffer_roAdd = function _ReadWriteByteBuffer_roAdd2(amount) {
  if (this.roffset + amount > this.woffset) {
    throw new Error("Outside of the bounds of writen data.");
  }
  this.roffset += amount;
  return this.roffset - amount;
};

// node_modules/@dcl/ecs/dist/serialization/crdt/types.js
var CrdtMessageType;
(function(CrdtMessageType2) {
  CrdtMessageType2[CrdtMessageType2["RESERVED"] = 0] = "RESERVED";
  CrdtMessageType2[CrdtMessageType2["PUT_COMPONENT"] = 1] = "PUT_COMPONENT";
  CrdtMessageType2[CrdtMessageType2["DELETE_COMPONENT"] = 2] = "DELETE_COMPONENT";
  CrdtMessageType2[CrdtMessageType2["DELETE_ENTITY"] = 3] = "DELETE_ENTITY";
  CrdtMessageType2[CrdtMessageType2["APPEND_VALUE"] = 4] = "APPEND_VALUE";
  CrdtMessageType2[CrdtMessageType2["PUT_COMPONENT_NETWORK"] = 5] = "PUT_COMPONENT_NETWORK";
  CrdtMessageType2[CrdtMessageType2["DELETE_COMPONENT_NETWORK"] = 6] = "DELETE_COMPONENT_NETWORK";
  CrdtMessageType2[CrdtMessageType2["DELETE_ENTITY_NETWORK"] = 7] = "DELETE_ENTITY_NETWORK";
  CrdtMessageType2[CrdtMessageType2["AUTHORITATIVE_PUT_COMPONENT"] = 8] = "AUTHORITATIVE_PUT_COMPONENT";
  CrdtMessageType2[CrdtMessageType2["MAX_MESSAGE_TYPE"] = 9] = "MAX_MESSAGE_TYPE";
})(CrdtMessageType || (CrdtMessageType = {}));
var CRDT_MESSAGE_HEADER_LENGTH = 8;
var ProcessMessageResultType;
(function(ProcessMessageResultType2) {
  ProcessMessageResultType2[ProcessMessageResultType2["StateUpdatedTimestamp"] = 1] = "StateUpdatedTimestamp";
  ProcessMessageResultType2[ProcessMessageResultType2["StateOutdatedTimestamp"] = 2] = "StateOutdatedTimestamp";
  ProcessMessageResultType2[ProcessMessageResultType2["NoChanges"] = 3] = "NoChanges";
  ProcessMessageResultType2[ProcessMessageResultType2["StateOutdatedData"] = 4] = "StateOutdatedData";
  ProcessMessageResultType2[ProcessMessageResultType2["StateUpdatedData"] = 5] = "StateUpdatedData";
  ProcessMessageResultType2[ProcessMessageResultType2["EntityWasDeleted"] = 6] = "EntityWasDeleted";
  ProcessMessageResultType2[ProcessMessageResultType2["EntityDeleted"] = 7] = "EntityDeleted";
})(ProcessMessageResultType || (ProcessMessageResultType = {}));

// node_modules/@dcl/ecs/dist/serialization/crdt/crdtMessageProtocol.js
var CrdtMessageProtocol;
(function(CrdtMessageProtocol2) {
  function validate2(buf) {
    const rem = buf.remainingBytes();
    if (rem < CRDT_MESSAGE_HEADER_LENGTH) {
      return false;
    }
    const messageLength = buf.getUint32(buf.currentReadOffset());
    if (rem < messageLength) {
      return false;
    }
    return true;
  }
  CrdtMessageProtocol2.validate = validate2;
  function readHeader(buf) {
    if (!validate2(buf)) {
      return null;
    }
    return {
      length: buf.readUint32(),
      type: buf.readUint32()
    };
  }
  CrdtMessageProtocol2.readHeader = readHeader;
  function getHeader(buf) {
    if (!validate2(buf)) {
      return null;
    }
    const currentOffset = buf.currentReadOffset();
    return {
      length: buf.getUint32(currentOffset),
      type: buf.getUint32(currentOffset + 4)
    };
  }
  CrdtMessageProtocol2.getHeader = getHeader;
  function consumeMessage(buf) {
    const header = getHeader(buf);
    if (!header) {
      return false;
    }
    buf.incrementReadOffset(header.length);
    return true;
  }
  CrdtMessageProtocol2.consumeMessage = consumeMessage;
})(CrdtMessageProtocol || (CrdtMessageProtocol = {}));

// node_modules/@dcl/ecs/dist/serialization/crdt/deleteComponent.js
var DeleteComponent;
(function(DeleteComponent2) {
  DeleteComponent2.MESSAGE_HEADER_LENGTH = 12;
  function write3(entity, componentId, timestamp, buf) {
    const messageLength = CRDT_MESSAGE_HEADER_LENGTH + DeleteComponent2.MESSAGE_HEADER_LENGTH;
    const startMessageOffset = buf.incrementWriteOffset(messageLength);
    buf.setUint32(startMessageOffset, messageLength);
    buf.setUint32(startMessageOffset + 4, CrdtMessageType.DELETE_COMPONENT);
    buf.setUint32(startMessageOffset + 8, entity);
    buf.setUint32(startMessageOffset + 12, componentId);
    buf.setUint32(startMessageOffset + 16, timestamp);
  }
  DeleteComponent2.write = write3;
  function read2(buf) {
    const header = CrdtMessageProtocol.readHeader(buf);
    if (!header) {
      return null;
    }
    if (header.type !== CrdtMessageType.DELETE_COMPONENT) {
      throw new Error("DeleteComponentOperation tried to read another message type.");
    }
    const msg = {
      ...header,
      entityId: buf.readUint32(),
      componentId: buf.readUint32(),
      timestamp: buf.readUint32()
    };
    return msg;
  }
  DeleteComponent2.read = read2;
})(DeleteComponent || (DeleteComponent = {}));

// node_modules/@dcl/ecs/dist/serialization/crdt/appendValue.js
var AppendValueOperation;
(function(AppendValueOperation2) {
  AppendValueOperation2.MESSAGE_HEADER_LENGTH = 16;
  function write3(entity, timestamp, componentId, data, buf) {
    const startMessageOffset = buf.incrementWriteOffset(CRDT_MESSAGE_HEADER_LENGTH + AppendValueOperation2.MESSAGE_HEADER_LENGTH);
    buf.writeBuffer(data, false);
    const messageLength = buf.currentWriteOffset() - startMessageOffset;
    buf.setUint32(startMessageOffset, messageLength);
    buf.setUint32(startMessageOffset + 4, CrdtMessageType.APPEND_VALUE);
    buf.setUint32(startMessageOffset + 8, entity);
    buf.setUint32(startMessageOffset + 12, componentId);
    buf.setUint32(startMessageOffset + 16, timestamp);
    const newLocal = messageLength - AppendValueOperation2.MESSAGE_HEADER_LENGTH - CRDT_MESSAGE_HEADER_LENGTH;
    buf.setUint32(startMessageOffset + 20, newLocal);
  }
  AppendValueOperation2.write = write3;
  function read2(buf) {
    const header = CrdtMessageProtocol.readHeader(buf);
    if (!header) {
      return null;
    }
    if (header.type !== CrdtMessageType.APPEND_VALUE) {
      throw new Error("AppendValueOperation tried to read another message type.");
    }
    return {
      ...header,
      entityId: buf.readUint32(),
      componentId: buf.readUint32(),
      timestamp: buf.readUint32(),
      data: buf.readBuffer()
    };
  }
  AppendValueOperation2.read = read2;
})(AppendValueOperation || (AppendValueOperation = {}));

// node_modules/@dcl/ecs/dist/serialization/crdt/deleteEntity.js
var DeleteEntity;
(function(DeleteEntity2) {
  DeleteEntity2.MESSAGE_HEADER_LENGTH = 4;
  function write3(entity, buf) {
    buf.writeUint32(CRDT_MESSAGE_HEADER_LENGTH + 4);
    buf.writeUint32(CrdtMessageType.DELETE_ENTITY);
    buf.writeUint32(entity);
  }
  DeleteEntity2.write = write3;
  function read2(buf) {
    const header = CrdtMessageProtocol.readHeader(buf);
    if (!header) {
      return null;
    }
    if (header.type !== CrdtMessageType.DELETE_ENTITY) {
      throw new Error("DeleteEntity tried to read another message type.");
    }
    return {
      ...header,
      entityId: buf.readUint32()
    };
  }
  DeleteEntity2.read = read2;
})(DeleteEntity || (DeleteEntity = {}));

// node_modules/@dcl/ecs/dist/serialization/crdt/putComponent.js
var PutComponentOperation;
(function(PutComponentOperation2) {
  PutComponentOperation2.MESSAGE_HEADER_LENGTH = 16;
  function write3(entity, timestamp, componentId, data, buf) {
    const startMessageOffset = buf.incrementWriteOffset(CRDT_MESSAGE_HEADER_LENGTH + PutComponentOperation2.MESSAGE_HEADER_LENGTH);
    buf.writeBuffer(data, false);
    const messageLength = buf.currentWriteOffset() - startMessageOffset;
    buf.setUint32(startMessageOffset, messageLength);
    buf.setUint32(startMessageOffset + 4, CrdtMessageType.PUT_COMPONENT);
    buf.setUint32(startMessageOffset + 8, entity);
    buf.setUint32(startMessageOffset + 12, componentId);
    buf.setUint32(startMessageOffset + 16, timestamp);
    const newLocal = messageLength - PutComponentOperation2.MESSAGE_HEADER_LENGTH - CRDT_MESSAGE_HEADER_LENGTH;
    buf.setUint32(startMessageOffset + 20, newLocal);
  }
  PutComponentOperation2.write = write3;
  function read2(buf) {
    const header = CrdtMessageProtocol.readHeader(buf);
    if (!header) {
      return null;
    }
    if (header.type !== CrdtMessageType.PUT_COMPONENT) {
      throw new Error("PutComponentOperation tried to read another message type.");
    }
    return {
      ...header,
      entityId: buf.readUint32(),
      componentId: buf.readUint32(),
      timestamp: buf.readUint32(),
      data: buf.readBuffer()
    };
  }
  PutComponentOperation2.read = read2;
})(PutComponentOperation || (PutComponentOperation = {}));

// node_modules/@dcl/ecs/dist/serialization/crdt/network/putComponentNetwork.js
var PutNetworkComponentOperation;
(function(PutNetworkComponentOperation2) {
  PutNetworkComponentOperation2.MESSAGE_HEADER_LENGTH = 20;
  function write3(entity, timestamp, componentId, networkId, data, buf) {
    const startMessageOffset = buf.incrementWriteOffset(CRDT_MESSAGE_HEADER_LENGTH + PutNetworkComponentOperation2.MESSAGE_HEADER_LENGTH);
    buf.writeBuffer(data, false);
    const messageLength = buf.currentWriteOffset() - startMessageOffset;
    buf.setUint32(startMessageOffset, messageLength);
    buf.setUint32(startMessageOffset + 4, CrdtMessageType.PUT_COMPONENT_NETWORK);
    buf.setUint32(startMessageOffset + 8, entity);
    buf.setUint32(startMessageOffset + 12, componentId);
    buf.setUint32(startMessageOffset + 16, timestamp);
    buf.setUint32(startMessageOffset + 20, networkId);
    const dataLength = messageLength - PutNetworkComponentOperation2.MESSAGE_HEADER_LENGTH - CRDT_MESSAGE_HEADER_LENGTH;
    buf.setUint32(startMessageOffset + 24, dataLength);
  }
  PutNetworkComponentOperation2.write = write3;
  function read2(buf) {
    const header = CrdtMessageProtocol.readHeader(buf);
    if (!header) {
      return null;
    }
    if (header.type !== CrdtMessageType.PUT_COMPONENT_NETWORK) {
      throw new Error("PutComponentNetworkOperation tried to read another message type.");
    }
    return {
      ...header,
      entityId: buf.readUint32(),
      componentId: buf.readUint32(),
      timestamp: buf.readUint32(),
      networkId: buf.readUint32(),
      data: buf.readBuffer()
    };
  }
  PutNetworkComponentOperation2.read = read2;
})(PutNetworkComponentOperation || (PutNetworkComponentOperation = {}));

// node_modules/@dcl/ecs/dist/serialization/crdt/network/deleteComponentNetwork.js
var DeleteComponentNetwork;
(function(DeleteComponentNetwork2) {
  DeleteComponentNetwork2.MESSAGE_HEADER_LENGTH = 16;
  function write3(entity, componentId, timestamp, networkId, buf) {
    const messageLength = CRDT_MESSAGE_HEADER_LENGTH + DeleteComponentNetwork2.MESSAGE_HEADER_LENGTH;
    const startMessageOffset = buf.incrementWriteOffset(messageLength);
    buf.setUint32(startMessageOffset, messageLength);
    buf.setUint32(startMessageOffset + 4, CrdtMessageType.DELETE_COMPONENT_NETWORK);
    buf.setUint32(startMessageOffset + 8, entity);
    buf.setUint32(startMessageOffset + 12, componentId);
    buf.setUint32(startMessageOffset + 16, timestamp);
    buf.setUint32(startMessageOffset + 20, networkId);
  }
  DeleteComponentNetwork2.write = write3;
  function read2(buf) {
    const header = CrdtMessageProtocol.readHeader(buf);
    if (!header) {
      return null;
    }
    if (header.type !== CrdtMessageType.DELETE_COMPONENT_NETWORK) {
      throw new Error("DeleteComponentOperation tried to read another message type.");
    }
    return {
      ...header,
      entityId: buf.readUint32(),
      componentId: buf.readUint32(),
      timestamp: buf.readUint32(),
      networkId: buf.readUint32()
    };
  }
  DeleteComponentNetwork2.read = read2;
})(DeleteComponentNetwork || (DeleteComponentNetwork = {}));

// node_modules/@dcl/ecs/dist/serialization/crdt/network/deleteEntityNetwork.js
var DeleteEntityNetwork;
(function(DeleteEntityNetwork2) {
  DeleteEntityNetwork2.MESSAGE_HEADER_LENGTH = 8;
  function write3(entity, networkId, buf) {
    buf.writeUint32(CRDT_MESSAGE_HEADER_LENGTH + DeleteEntityNetwork2.MESSAGE_HEADER_LENGTH);
    buf.writeUint32(CrdtMessageType.DELETE_ENTITY_NETWORK);
    buf.writeUint32(entity);
    buf.writeUint32(networkId);
  }
  DeleteEntityNetwork2.write = write3;
  function read2(buf) {
    const header = CrdtMessageProtocol.readHeader(buf);
    if (!header) {
      return null;
    }
    if (header.type !== CrdtMessageType.DELETE_ENTITY_NETWORK) {
      throw new Error("DeleteEntityNetwork tried to read another message type.");
    }
    return {
      ...header,
      entityId: buf.readUint32(),
      networkId: buf.readUint32()
    };
  }
  DeleteEntityNetwork2.read = read2;
})(DeleteEntityNetwork || (DeleteEntityNetwork = {}));

// node_modules/@dcl/ecs/dist/serialization/crdt/authoritativePutComponent.js
var AuthoritativePutComponentOperation;
(function(AuthoritativePutComponentOperation2) {
  AuthoritativePutComponentOperation2.MESSAGE_HEADER_LENGTH = 16;
  function write3(entity, timestamp, componentId, data, buf) {
    const startMessageOffset = buf.incrementWriteOffset(CRDT_MESSAGE_HEADER_LENGTH + AuthoritativePutComponentOperation2.MESSAGE_HEADER_LENGTH);
    buf.writeBuffer(data, false);
    const messageLength = buf.currentWriteOffset() - startMessageOffset;
    buf.setUint32(startMessageOffset, messageLength);
    buf.setUint32(startMessageOffset + 4, CrdtMessageType.AUTHORITATIVE_PUT_COMPONENT);
    buf.setUint32(startMessageOffset + 8, entity);
    buf.setUint32(startMessageOffset + 12, componentId);
    buf.setUint32(startMessageOffset + 16, timestamp);
    const newLocal = messageLength - AuthoritativePutComponentOperation2.MESSAGE_HEADER_LENGTH - CRDT_MESSAGE_HEADER_LENGTH;
    buf.setUint32(startMessageOffset + 20, newLocal);
  }
  AuthoritativePutComponentOperation2.write = write3;
  function read2(buf) {
    const header = CrdtMessageProtocol.readHeader(buf);
    if (!header) {
      return null;
    }
    if (header.type !== CrdtMessageType.AUTHORITATIVE_PUT_COMPONENT) {
      throw new Error("AuthoritativePutComponentOperation tried to read another message type.");
    }
    return {
      ...header,
      entityId: buf.readUint32(),
      componentId: buf.readUint32(),
      timestamp: buf.readUint32(),
      data: buf.readBuffer()
    };
  }
  AuthoritativePutComponentOperation2.read = read2;
})(AuthoritativePutComponentOperation || (AuthoritativePutComponentOperation = {}));

// node_modules/@dcl/ecs/dist/systems/crdt/utils.js
var CrdtUtils;
(function(CrdtUtils2) {
  let SynchronizedEntityType;
  (function(SynchronizedEntityType2) {
    SynchronizedEntityType2[SynchronizedEntityType2["NETWORKED"] = 0] = "NETWORKED";
    SynchronizedEntityType2[SynchronizedEntityType2["RENDERER"] = 1] = "RENDERER";
  })(SynchronizedEntityType = CrdtUtils2.SynchronizedEntityType || (CrdtUtils2.SynchronizedEntityType = {}));
})(CrdtUtils || (CrdtUtils = {}));
function dataCompare(a, b) {
  if (a === b)
    return 0;
  if (a === null && b !== null)
    return -1;
  if (a !== null && b === null)
    return 1;
  if (a instanceof Uint8Array && b instanceof Uint8Array) {
    const lengthDifference = a.byteLength - b.byteLength;
    if (lengthDifference !== 0) {
      return lengthDifference > 0 ? 1 : -1;
    }
    let res2;
    for (let i = 0, n = a.byteLength; i < n; i++) {
      res2 = a[i] - b[i];
      if (res2 !== 0) {
        return res2 > 0 ? 1 : -1;
      }
    }
    return 0;
  }
  if (typeof a === "string") {
    const lengthDifference = a.length - b.length;
    if (lengthDifference !== 0) {
      return lengthDifference > 0 ? 1 : -1;
    }
    return a.localeCompare(b);
  }
  return a > b ? 1 : -1;
}

// node_modules/@dcl/ecs/dist/engine/readonly.js
function deepReadonly(val) {
  if (val === null || typeof val !== "object") {
    return val;
  }
  if (Array.isArray(val)) {
    return Object.freeze([...val]);
  }
  return Object.freeze({ ...val });
}

// node_modules/@dcl/ecs/dist/engine/lww-element-set-component-definition.js
var NO_UPDATES = Object.freeze([]);
var MAX_RETAINED_SCRATCH_BYTES = 16 * 1024;
function incrementTimestamp(entity, timestamps) {
  const newTimestamp = (timestamps.get(entity) || 0) + 1;
  timestamps.set(entity, newTimestamp);
  return newTimestamp;
}
function createDumpLwwFunctionFromCrdt(componentId, timestamps, schema, data) {
  return function dumpCrdtState(buffer2, filterEntity) {
    let scratch;
    for (const [entity, timestamp] of timestamps) {
      if (filterEntity) {
        if (!filterEntity(entity))
          continue;
      }
      if (data.has(entity)) {
        const it = data.get(entity);
        if (!scratch) {
          scratch = new ReadWriteByteBuffer();
        } else {
          scratch.buffer().fill(0);
          scratch.resetBuffer();
        }
        schema.serialize(it, scratch);
        PutComponentOperation.write(entity, timestamp, componentId, scratch.toBinary(), buffer2);
        if (scratch.buffer().byteLength > MAX_RETAINED_SCRATCH_BYTES) {
          scratch = void 0;
        }
      } else {
        DeleteComponent.write(entity, componentId, timestamp, buffer2);
      }
    }
  };
}
var __GLOBAL_ENTITY = "__GLOBAL_ENTITY";
function createCrdtRuleValidator(timestamps, schema, data, _lastSentData) {
  function crdtRuleForCurrentState(message) {
    const { entityId, timestamp } = message;
    const currentTimestamp = timestamps.get(entityId);
    if (currentTimestamp === void 0 || currentTimestamp < timestamp) {
      return ProcessMessageResultType.StateUpdatedTimestamp;
    }
    if (currentTimestamp > timestamp) {
      return ProcessMessageResultType.StateOutdatedTimestamp;
    }
    if (message.type === CrdtMessageType.DELETE_COMPONENT && !data.has(entityId)) {
      return ProcessMessageResultType.NoChanges;
    }
    let currentDataGreater = 0;
    if (data.has(entityId)) {
      const writeBuffer = new ReadWriteByteBuffer();
      schema.serialize(data.get(entityId), writeBuffer);
      currentDataGreater = dataCompare(writeBuffer.toBinary(), message.data || null);
    } else {
      currentDataGreater = dataCompare(null, message.data);
    }
    if (currentDataGreater === 0) {
      return ProcessMessageResultType.NoChanges;
    } else if (currentDataGreater > 0) {
      return ProcessMessageResultType.StateOutdatedData;
    } else {
      return ProcessMessageResultType.StateUpdatedData;
    }
  }
  return crdtRuleForCurrentState;
}
function createForceUpdateLwwFromCrdt(componentId, timestamps, schema, data) {
  return (msg) => {
    const buffer2 = new ReadWriteByteBuffer(msg.data);
    const deserializedValue = schema.deserialize(buffer2);
    data.set(msg.entityId, deserializedValue);
    timestamps.set(msg.entityId, msg.timestamp);
    return [null, deserializedValue];
  };
}
function createUpdateLwwFromCrdt(componentId, timestamps, schema, data, lastSentData, receivedIsNotSent = false) {
  const crdtRuleForCurrentState = createCrdtRuleValidator(timestamps, schema, data, lastSentData);
  return (msg) => {
    if (msg.type !== CrdtMessageType.PUT_COMPONENT && msg.type !== CrdtMessageType.PUT_COMPONENT_NETWORK && msg.type !== CrdtMessageType.DELETE_COMPONENT && msg.type !== CrdtMessageType.DELETE_COMPONENT_NETWORK)
      return [null, data.get(msg.entityId)];
    const action = crdtRuleForCurrentState(msg);
    const entity = msg.entityId;
    switch (action) {
      case ProcessMessageResultType.StateUpdatedData:
      case ProcessMessageResultType.StateUpdatedTimestamp: {
        timestamps.set(entity, msg.timestamp);
        if (msg.type === CrdtMessageType.PUT_COMPONENT || msg.type === CrdtMessageType.PUT_COMPONENT_NETWORK) {
          const buf = new ReadWriteByteBuffer(msg.data);
          data.set(entity, schema.deserialize(buf));
          if (receivedIsNotSent) {
            lastSentData.delete(entity);
          } else {
            lastSentData.set(entity, new Uint8Array(msg.data));
          }
        } else {
          data.delete(entity);
          lastSentData.delete(entity);
        }
        return [null, data.get(entity)];
      }
      case ProcessMessageResultType.StateOutdatedTimestamp:
      case ProcessMessageResultType.StateOutdatedData: {
        if (data.has(entity)) {
          const writeBuffer = new ReadWriteByteBuffer();
          schema.serialize(data.get(entity), writeBuffer);
          return [
            {
              type: CrdtMessageType.PUT_COMPONENT,
              componentId,
              data: writeBuffer.toBinary(),
              entityId: entity,
              timestamp: timestamps.get(entity)
            },
            data.get(entity)
          ];
        } else {
          return [
            {
              type: CrdtMessageType.DELETE_COMPONENT,
              componentId,
              entityId: entity,
              timestamp: timestamps.get(entity)
            },
            void 0
          ];
        }
      }
    }
    return [null, data.get(entity)];
  };
}
function createGetCrdtMessagesForLww(componentId, timestamps, dirtyIterator, schema, data, lastSentData) {
  return function* () {
    const writeBuffer = new ReadWriteByteBuffer();
    for (const entity of dirtyIterator) {
      if (data.has(entity)) {
        writeBuffer.resetBuffer();
        schema.serialize(data.get(entity), writeBuffer);
        const previousBytes = lastSentData.get(entity);
        if (previousBytes && dataCompare(writeBuffer.toBinary(), previousBytes) === 0) {
          continue;
        }
        const currentBytes = writeBuffer.toCopiedBinary();
        const newTimestamp = incrementTimestamp(entity, timestamps);
        lastSentData.set(entity, currentBytes);
        const msg = {
          type: CrdtMessageType.PUT_COMPONENT,
          componentId,
          entityId: entity,
          data: currentBytes,
          timestamp: newTimestamp
        };
        yield msg;
      } else {
        lastSentData.delete(entity);
        const newTimestamp = incrementTimestamp(entity, timestamps);
        const msg = {
          type: CrdtMessageType.DELETE_COMPONENT,
          componentId,
          entityId: entity,
          timestamp: newTimestamp
        };
        yield msg;
      }
    }
    dirtyIterator.clear();
  };
}
function createComponentDefinitionFromSchema(componentName, componentId, schema, builtWith) {
  let data = /* @__PURE__ */ new Map();
  let dirtyIterator = /* @__PURE__ */ new Set();
  const timestamps = /* @__PURE__ */ new Map();
  const lastSentData = /* @__PURE__ */ new Map();
  const onChangeCallbacks = /* @__PURE__ */ new Map();
  const validateCallbacks = /* @__PURE__ */ new Map();
  const receivedIsNotSent = builtWith?.authoritativePuts === true;
  let core;
  let resend = /* @__PURE__ */ new Set();
  function forgetLastSent(entity) {
    if (core) {
      resend.add(entity);
    } else {
      lastSentData.delete(entity);
    }
  }
  let coreHoldsValues = false;
  function heldByCore(entity) {
    return coreHoldsValues ? core.bytes(componentId, entity) : void 0;
  }
  let getCrdtUpdates = createGetCrdtMessagesForLww(componentId, timestamps, dirtyIterator, schema, data, lastSentData);
  let updateFromCrdt = createUpdateLwwFromCrdt(componentId, timestamps, schema, data, lastSentData, receivedIsNotSent);
  let forceUpdateFromCrdt = createForceUpdateLwwFromCrdt(componentId, timestamps, schema, data);
  let dryRunUpdateFromCrdt = createCrdtRuleValidator(timestamps, schema, data, lastSentData);
  let dumpCrdtStateToBuffer = createDumpLwwFunctionFromCrdt(componentId, timestamps, schema, data);
  let native;
  let absent;
  let storeRefused = false;
  let sendTouched = false;
  function useNativeStore(offered, kind) {
    const taken = offered.store.take(componentId, kind, data, dirtyIterator, definition, deepReadonly);
    if (!taken) {
      storeRefused = true;
      return false;
    }
    native = taken;
    absent = offered.store.absent;
    data = taken.data;
    dirtyIterator = taken.dirty;
    resend = taken.resend;
    getCrdtUpdates = createGetCrdtMessagesForLww(componentId, timestamps, dirtyIterator, schema, data, lastSentData);
    updateFromCrdt = createUpdateLwwFromCrdt(componentId, timestamps, schema, data, lastSentData, receivedIsNotSent);
    forceUpdateFromCrdt = createForceUpdateLwwFromCrdt(componentId, timestamps, schema, data);
    dryRunUpdateFromCrdt = createCrdtRuleValidator(timestamps, schema, data, lastSentData);
    dumpCrdtStateToBuffer = createDumpLwwFunctionFromCrdt(componentId, timestamps, schema, data);
    return taken.written;
  }
  function* iterateValues() {
    for (const [entity, component] of data) {
      yield [entity, component];
    }
  }
  function* iterateDirty() {
    for (const entity of dirtyIterator) {
      yield entity;
    }
  }
  function updateFromCrdtWithCore(core2, msg) {
    const put = msg.type === CrdtMessageType.PUT_COMPONENT || msg.type === CrdtMessageType.PUT_COMPONENT_NETWORK;
    if (!put && msg.type !== CrdtMessageType.DELETE_COMPONENT && msg.type !== CrdtMessageType.DELETE_COMPONENT_NETWORK)
      return [null, data.get(msg.entityId)];
    const entity = msg.entityId;
    const [action, timestamp, current] = core2.receive(componentId, put, entity, msg.timestamp, put ? msg.data : void 0);
    if (action === 1) {
      if (put) {
        data.set(entity, schema.deserialize(new ReadWriteByteBuffer(msg.data)));
        if (receivedIsNotSent)
          forgetLastSent(entity);
      } else {
        data.delete(entity);
      }
    } else if (action === 2) {
      return current ? [
        {
          type: CrdtMessageType.PUT_COMPONENT,
          componentId,
          data: current,
          entityId: entity,
          timestamp
        },
        data.get(entity)
      ] : [
        {
          type: CrdtMessageType.DELETE_COMPONENT,
          componentId,
          entityId: entity,
          timestamp
        },
        void 0
      ];
    }
    return [null, data.get(entity)];
  }
  function timestampWithCore(core2, entity) {
    for (const [stamped, timestamp] of core2.timestamps(componentId)) {
      if (stamped === entity)
        return timestamp;
    }
    return void 0;
  }
  function dryRunUpdateFromCrdtWithCore(core2, message) {
    const { entityId, timestamp } = message;
    const currentTimestamp = timestampWithCore(core2, entityId);
    if (currentTimestamp === void 0 || currentTimestamp < timestamp) {
      return ProcessMessageResultType.StateUpdatedTimestamp;
    }
    if (currentTimestamp > timestamp) {
      return ProcessMessageResultType.StateOutdatedTimestamp;
    }
    const current = core2.bytes(componentId, entityId);
    if (message.type === CrdtMessageType.DELETE_COMPONENT && !current) {
      return ProcessMessageResultType.NoChanges;
    }
    const currentDataGreater = current ? dataCompare(current, message.data || null) : dataCompare(null, message.data);
    if (currentDataGreater === 0) {
      return ProcessMessageResultType.NoChanges;
    } else if (currentDataGreater > 0) {
      return ProcessMessageResultType.StateOutdatedData;
    } else {
      return ProcessMessageResultType.StateUpdatedData;
    }
  }
  const definition = {
    get componentId() {
      return componentId;
    },
    get componentName() {
      return componentName;
    },
    get componentType() {
      return 0;
    },
    schema,
    has(entity) {
      if (native)
        return native.has(entity);
      return data.has(entity) || heldByCore(entity) !== void 0;
    },
    deleteFrom(entity, markAsDirty = true) {
      const had = data.has(entity);
      const component = data.get(entity);
      if (data.delete(entity) && markAsDirty) {
        dirtyIterator.add(entity);
      }
      forgetLastSent(entity);
      return had ? component : null;
    },
    entityDeleted(entity, markAsDirty) {
      if (data.delete(entity) && markAsDirty) {
        dirtyIterator.add(entity);
      }
      forgetLastSent(entity);
    },
    getOrNull(entity) {
      if (native) {
        const value = native.getOrNull(entity);
        if (value !== absent)
          return value;
      }
      if (!data.has(entity)) {
        const held = heldByCore(entity);
        return held ? deepReadonly(schema.deserialize(new ReadWriteByteBuffer(held))) : null;
      }
      return deepReadonly(data.get(entity));
    },
    get(entity) {
      if (native) {
        const value = native.get(entity);
        if (value !== absent)
          return value;
      }
      if (!data.has(entity)) {
        const held = heldByCore(entity);
        if (held)
          return deepReadonly(schema.deserialize(new ReadWriteByteBuffer(held)));
        throw new Error(`[getFrom] Component ${componentName} for entity #${entity} not found`);
      }
      return deepReadonly(data.get(entity));
    },
    create(entity, value) {
      if (data.has(entity)) {
        throw new Error(`[create] Component ${componentName} for ${entity} already exists`);
      }
      const usedValue = value === void 0 ? schema.create() : schema.extend ? schema.extend(value) : value;
      data.set(entity, usedValue);
      dirtyIterator.add(entity);
      return usedValue;
    },
    createOrReplace(entity, value) {
      const usedValue = value === void 0 ? schema.create() : schema.extend ? schema.extend(value) : value;
      data.set(entity, usedValue);
      dirtyIterator.add(entity);
      forgetLastSent(entity);
      return usedValue;
    },
    getMutableOrNull(entity) {
      if (native) {
        const value = native.getMutableOrNull(entity);
        if (sendTouched && value !== null)
          forgetLastSent(entity);
        return value;
      }
      if (!data.has(entity)) {
        return null;
      }
      dirtyIterator.add(entity);
      if (sendTouched)
        forgetLastSent(entity);
      return data.get(entity);
    },
    getOrCreateMutable(entity, value) {
      if (!data.has(entity)) {
        return this.create(entity, value);
      } else {
        dirtyIterator.add(entity);
        if (sendTouched)
          forgetLastSent(entity);
        return data.get(entity);
      }
    },
    getMutable(entity) {
      const component = this.getMutableOrNull(entity);
      if (component === null) {
        throw new Error(`[mutable] Component ${componentName} for ${entity} not found`);
      }
      return component;
    },
    iterator() {
      if (native)
        return native.iterator();
      return iterateValues();
    },
    dirtyIterator() {
      if (native)
        return native.dirtyIterator();
      return iterateDirty();
    },
    getCrdtUpdates(only) {
      if (core)
        return core.updates(componentId, only);
      if (native?.unchanged?.())
        return NO_UPDATES;
      return getCrdtUpdates();
    },
    updateFromCrdt(msg) {
      return core ? updateFromCrdtWithCore(core, msg) : updateFromCrdt(msg);
    },
    __forceUpdateFromCrdt(msg) {
      const forced = msg;
      if (!core)
        return forceUpdateFromCrdt(forced);
      const value = schema.deserialize(new ReadWriteByteBuffer(forced.data));
      data.set(forced.entityId, value);
      core.force(componentId, forced.entityId, forced.timestamp, forced.data);
      return [null, value];
    },
    __dry_run_updateFromCrdt(msg) {
      return core ? dryRunUpdateFromCrdtWithCore(core, msg) : dryRunUpdateFromCrdt(msg);
    },
    dumpCrdtStateToBuffer(buffer2, filterEntity) {
      if (!core)
        return dumpCrdtStateToBuffer(buffer2, filterEntity);
      createDumpLwwFunctionFromCrdt(componentId, new Map(core.timestamps(componentId)), schema, data)(buffer2, filterEntity);
    },
    validateBeforeChange(entityOrCb, cb) {
      if (arguments.length === 1) {
        validateCallbacks.set(__GLOBAL_ENTITY, entityOrCb);
      } else {
        if (cb) {
          validateCallbacks.set(entityOrCb, cb);
        }
      }
    },
    __run_validateBeforeChange(entity, newValue, senderAddress, createdBy) {
      const cb = entity && validateCallbacks.get(entity);
      const globalCb = validateCallbacks.get(__GLOBAL_ENTITY);
      const currentValue = data.get(entity);
      const value = { entity, currentValue, newValue, senderAddress, createdBy };
      const globalResult = globalCb?.(value) ?? true;
      const entityResult = (globalResult && cb?.(value)) ?? true;
      return globalResult && entityResult;
    },
    getCrdtState(entity) {
      const componentData = data.get(entity);
      const timestamp = core ? timestampWithCore(core, entity) : timestamps.get(entity);
      if (componentData && timestamp !== void 0) {
        const buffer2 = new ReadWriteByteBuffer();
        schema.serialize(deepReadonly(componentData), buffer2);
        return { data: buffer2.toBinary(), timestamp };
      }
      return null;
    },
    onChange(entity, cb) {
      const cbs = onChangeCallbacks.get(entity) ?? [];
      cbs.push(cb);
      onChangeCallbacks.set(entity, cbs);
      core?.notify(componentId);
    },
    __useNativeCore(offered) {
      sendTouched = offered.sendTouched === true;
      const description = schema.jsonSchema;
      const kind = description.serializationType === "transform" ? "transform" : description.serializationType === "protocol-buffer" ? description.protocolBuffer : void 0;
      if (offered.store) {
        if (!native && !storeRefused && useNativeStore(offered, timestamps.size > 0 ? void 0 : kind)) {
          core = offered;
          if (onChangeCallbacks.size > 0)
            core.notify(componentId);
          core.receiving?.decoder(componentId, (bytes) => schema.deserialize(new ReadWriteByteBuffer(bytes)));
        }
        return !!core;
      }
      if (core || !kind || timestamps.size > 0)
        return !!core;
      if (offered.component(componentId, kind, data, dirtyIterator, resend)) {
        core = offered;
        if (onChangeCallbacks.size > 0)
          core.notify(componentId);
      }
      return !!core;
    },
    __nativeCore() {
      return core;
    },
    __nativeCoreHoldsValues() {
      coreHoldsValues = !!core;
    },
    __onChangeCallbacks(entity, value) {
      const cbs = onChangeCallbacks.get(entity);
      if (!cbs)
        return;
      for (const cb of cbs) {
        cb(value);
      }
    }
  };
  return definition;
}

// node_modules/@dcl/ecs/dist/systems/crdt/listed.js
function listedComponents(engine6) {
  let listed = [];
  let listedById = /* @__PURE__ */ new Map();
  let listedVersion = -1;
  let tellings = 0;
  function components() {
    const version = engine6.componentsVersion();
    if (version !== listedVersion) {
      const before = listedById;
      listed = [];
      listedById = /* @__PURE__ */ new Map();
      for (const component of engine6.componentsIter()) {
        const id = component.componentId;
        const kept = before.get(id);
        const entry = kept?.component === component ? kept : {
          component,
          id,
          growOnly: component.componentType === 1,
          written: void 0,
          told: 0
        };
        listed.push(entry);
        listedById.set(id, entry);
      }
      listedVersion = version;
    }
    return listed;
  }
  function changed() {
    return engine6.componentsVersion() !== listedVersion;
  }
  function remaining(list, at, reached) {
    for (let before = 0; before <= at; before++)
      reached.add(list[before].component);
    return components().filter((entry) => !reached.has(entry.component));
  }
  function offered(entry, core) {
    if (entry.written !== void 0)
      return entry.written;
    const written = !!entry.component.__useNativeCore?.(core);
    if (written || core.store)
      entry.written = written;
    return written;
  }
  function coreWrites(entry) {
    if (entry.written === void 0 && !entry.growOnly && entry.component.__nativeCore?.()) {
      entry.written = true;
    }
    return entry.written === true;
  }
  function tellPending(core, holding) {
    if (!core.pending)
      return 0;
    tellings += 1;
    for (const id of core.pending(holding)) {
      const entry = listedById.get(id);
      if (entry)
        entry.told = tellings;
    }
    return tellings;
  }
  function quiet(entry, updates) {
    return updates === NO_UPDATES || entry.growOnly && Array.isArray(updates) && updates.length === 0;
  }
  return { components, changed, remaining, offered, coreWrites, tellPending, quiet };
}

// node_modules/@dcl/ecs/dist/systems/crdt/authoritative.js
function authoritativeCrdtSceneSystem(engine6, onProcessEntityComponentChange, acceptNativeCore, builtWith) {
  const transports = [];
  const sendOrder = [];
  let core;
  let coreTransport;
  let receiving;
  let coreTransportId = 0;
  const networkEntity = componentNumberFromName("core-schema::Network-Entity");
  const syncComponents = componentNumberFromName("core-schema::Sync-Components");
  const receivedMessages = [];
  const broadcastMessages = [];
  function readChunkMessage(chunkMessage, transportId, messages) {
    const buffer2 = new ReadWriteByteBuffer(chunkMessage);
    let header;
    while (header = CrdtMessageProtocol.getHeader(buffer2)) {
      const offset = buffer2.currentReadOffset();
      let message = void 0;
      if (header.type === CrdtMessageType.DELETE_COMPONENT) {
        message = DeleteComponent.read(buffer2);
      } else if (header.type === CrdtMessageType.PUT_COMPONENT) {
        message = PutComponentOperation.read(buffer2);
      } else if (header.type === CrdtMessageType.AUTHORITATIVE_PUT_COMPONENT) {
        message = AuthoritativePutComponentOperation.read(buffer2);
      } else if (header.type === CrdtMessageType.DELETE_ENTITY) {
        message = DeleteEntity.read(buffer2);
      } else if (header.type === CrdtMessageType.APPEND_VALUE) {
        message = AppendValueOperation.read(buffer2);
      } else {
        buffer2.incrementReadOffset(header.length);
      }
      if (message) {
        messages.push({
          ...message,
          transportId,
          messageBuffer: buffer2.buffer().subarray(offset, buffer2.currentReadOffset())
        });
      }
    }
  }
  function parseChunkMessage(transportId) {
    return function parseChunkMessage2(chunkMessage) {
      const waiting = receivedMessages.length;
      readChunkMessage(chunkMessage, transportId, receivedMessages);
      if (receiving && receivedMessages.length > waiting)
        receiving.mark(receivedMessages.length - waiting);
    };
  }
  function getMessages(value) {
    const messagesToProcess = value.splice(0, value.length);
    return messagesToProcess;
  }
  function isTrustedForReservedEntities(transportId) {
    return transportId !== void 0 && !!transports[transportId]?.allowReservedEntities;
  }
  async function receiveMessages() {
    const entitiesShouldBeCleaned = [];
    if (receiving) {
      const alone = transports.every((transport) => transport === coreTransport || transport.type === "network");
      const handedBack = [];
      for (let next = receiving.next(alone); next !== void 0; next = receiving.next(alone)) {
        if (typeof next === "number") {
          for (const msg of receivedMessages.splice(0, next))
            receiveMessage(msg, entitiesShouldBeCleaned);
        } else {
          readChunkMessage(next, coreTransportId, handedBack);
          for (const msg of handedBack.splice(0, handedBack.length))
            receiveMessage(msg, entitiesShouldBeCleaned);
        }
      }
    }
    for (const msg of getMessages(receivedMessages))
      receiveMessage(msg, entitiesShouldBeCleaned);
    for (const entity of entitiesShouldBeCleaned) {
      for (const definition of engine6.componentsIter()) {
        definition.entityDeleted(entity, true);
      }
      engine6.entityContainer.updateRemovedEntity(entity);
      receiving?.removed(entity);
      if (entity > MAX_U16)
        core?.input?.deleted();
      onProcessEntityComponentChange && onProcessEntityComponentChange(entity, CrdtMessageType.DELETE_ENTITY);
    }
  }
  function receiveMessage(msg, entitiesShouldBeCleaned) {
    if (msg.type === CrdtMessageType.DELETE_ENTITY) {
      const isReserved = engine6.entityContainer.getEntityState(msg.entityId) === EntityState.Reserved;
      if (isReserved && !isTrustedForReservedEntities(msg.transportId)) {
        return;
      }
      entitiesShouldBeCleaned.push(msg.entityId);
      broadcastMessages.push(msg);
      return;
    }
    const entityState = engine6.entityContainer.getEntityState(msg.entityId);
    if (entityState === EntityState.Removed)
      return;
    if (entityState === EntityState.Reserved && !isTrustedForReservedEntities(msg.transportId))
      return;
    if (entityState === EntityState.Unknown) {
      engine6.entityContainer.updateUsedEntity(msg.entityId);
      if (msg.entityId > MAX_U16)
        core?.input?.deleted();
    }
    if (entityState !== EntityState.Reserved || isTrustedForReservedEntities(coreTransportId)) {
      receiving?.used(msg.entityId);
    }
    if ("componentId" in msg) {
      const component = engine6.getComponentOrNull(msg.componentId);
      if (component) {
        const tryUpdate = () => {
          try {
            return msg.type === CrdtMessageType.AUTHORITATIVE_PUT_COMPONENT ? component.__forceUpdateFromCrdt(msg) : component.updateFromCrdt(msg);
          } catch (e) {
            console.error("[receiveMessages] ERROR processing message", msg, e);
            return null;
          }
        };
        const result = tryUpdate();
        if (!result)
          return;
        const [conflictMessage, value] = result;
        if (!conflictMessage) {
          broadcastMessages.push(msg);
          onProcessEntityComponentChange && onProcessEntityComponentChange(msg.entityId, msg.type, component, value);
        }
      } else {
        broadcastMessages.push(msg);
      }
    }
  }
  function entitiesSharedWithPeers() {
    if (!core || transports.some((transport) => transport !== coreTransport && transport.type !== "network")) {
      return void 0;
    }
    const shared = /* @__PURE__ */ new Set();
    for (const number of [networkEntity, syncComponents]) {
      const component = engine6.getComponentOrNull(number);
      if (component)
        for (const [entity] of component.iterator())
          shared.add(entity);
    }
    return shared;
  }
  const { components, changed, remaining, offered, coreWrites, tellPending, quiet } = listedComponents(engine6);
  function reportWrittenByCore(written) {
    if (!onProcessEntityComponentChange)
      return;
    for (let at = 0; at < written.length; at += 3) {
      const component = engine6.getComponentOrNull(written[at]);
      const entity = written[at + 1];
      if (!component)
        continue;
      if (written[at + 2]) {
        onProcessEntityComponentChange(entity, CrdtMessageType.PUT_COMPONENT, component, component.get(entity));
      } else {
        onProcessEntityComponentChange(entity, CrdtMessageType.DELETE_COMPONENT, component, void 0);
      }
    }
  }
  function holdCoreChanges(core2) {
    let written = core2.hold();
    reportWrittenByCore(written);
    while (written.length > 0) {
      written = core2.hold(true);
      reportWrittenByCore(written);
    }
  }
  async function sendMessagesThroughCore(core2, entitiesDeletedThisTick) {
    getMessages(broadcastMessages);
    const transport = coreTransport;
    const buffer2 = new ReadWriteByteBuffer();
    if (core2.hold)
      holdCoreChanges(core2);
    let list = components();
    let reached;
    for (let at = 0; at < list.length; at++) {
      const entry = list[at];
      if (entry.written ?? offered(entry, core2))
        continue;
      const component = entry.component;
      const updates = component.getCrdtUpdates();
      for (const message of updates) {
        if (transport.filter(message)) {
          if (message.type === CrdtMessageType.PUT_COMPONENT) {
            PutComponentOperation.write(message.entityId, message.timestamp, message.componentId, message.data, buffer2);
          } else if (message.type === CrdtMessageType.DELETE_COMPONENT) {
            DeleteComponent.write(message.entityId, component.componentId, message.timestamp, buffer2);
          } else if (message.type === CrdtMessageType.APPEND_VALUE) {
            AppendValueOperation.write(message.entityId, message.timestamp, message.componentId, message.data, buffer2);
          }
        }
        if (onProcessEntityComponentChange) {
          const rawValue = message.type === CrdtMessageType.PUT_COMPONENT || message.type === CrdtMessageType.APPEND_VALUE ? component.get(message.entityId) : void 0;
          onProcessEntityComponentChange(message.entityId, message.type, component, rawValue);
        }
      }
      if (!quiet(entry, updates) && changed()) {
        list = remaining(list, at, reached ?? (reached = /* @__PURE__ */ new Set()));
        at = -1;
      }
    }
    const { received, written } = core2.flush(entitiesDeletedThisTick, buffer2.toBinary());
    reportWrittenByCore(written);
    if (onProcessEntityComponentChange) {
      for (const entityId of entitiesDeletedThisTick) {
        onProcessEntityComponentChange(entityId, CrdtMessageType.DELETE_ENTITY);
      }
    }
    const reply = await received;
    if (reply.byteLength && transport.onmessage)
      transport.onmessage(reply);
  }
  async function sendMessages(entitiesDeletedThisTick) {
    if (core && transports.length === 1) {
      return sendMessagesThroughCore(core, entitiesDeletedThisTick);
    }
    const shared = entitiesSharedWithPeers();
    const crdtMessages = getMessages(broadcastMessages);
    const buffer2 = new ReadWriteByteBuffer();
    const holds = shared !== void 0 && core?.hold !== void 0;
    let list = components();
    let reached;
    let told = core ? tellPending(core, holds) : 0;
    for (let at = 0; at < list.length; at++) {
      const entry = list[at];
      if (told !== 0 && entry.told !== told && (entry.written ?? coreWrites(entry)))
        continue;
      const component = entry.component;
      const updates = component.getCrdtUpdates(shared);
      let ran = !quiet(entry, updates);
      for (const message of updates) {
        const offset = buffer2.currentWriteOffset();
        if (transports.some((t) => t.filter(message))) {
          if (message.type === CrdtMessageType.PUT_COMPONENT) {
            PutComponentOperation.write(message.entityId, message.timestamp, message.componentId, message.data, buffer2);
          } else if (message.type === CrdtMessageType.DELETE_COMPONENT) {
            DeleteComponent.write(message.entityId, component.componentId, message.timestamp, buffer2);
          } else if (message.type === CrdtMessageType.APPEND_VALUE) {
            AppendValueOperation.write(message.entityId, message.timestamp, message.componentId, message.data, buffer2);
          }
          crdtMessages.push({
            ...message,
            messageBuffer: buffer2.buffer().subarray(offset, buffer2.currentWriteOffset())
          });
        }
        if (onProcessEntityComponentChange) {
          const rawValue = message.type === CrdtMessageType.PUT_COMPONENT || message.type === CrdtMessageType.APPEND_VALUE ? component.get(message.entityId) : void 0;
          onProcessEntityComponentChange(message.entityId, message.type, component, rawValue);
        }
      }
      if (holds && (entry.written ?? offered(entry, core))) {
        reportWrittenByCore(core.hold(false, entry.id));
        ran = true;
      }
      if (ran) {
        if (changed()) {
          list = remaining(list, at, reached ?? (reached = /* @__PURE__ */ new Set()));
          at = -1;
        }
        if (told !== 0)
          told = tellPending(core, false);
      }
    }
    for (const entityId of entitiesDeletedThisTick) {
      const offset = buffer2.currentWriteOffset();
      DeleteEntity.write(entityId, buffer2);
      crdtMessages.push({
        type: CrdtMessageType.DELETE_ENTITY,
        entityId,
        messageBuffer: buffer2.buffer().subarray(offset, buffer2.currentWriteOffset())
      });
      onProcessEntityComponentChange && onProcessEntityComponentChange(entityId, CrdtMessageType.DELETE_ENTITY);
    }
    for (const { transport, id: transportId } of sendOrder) {
      const transportBuffer = new ReadWriteByteBuffer();
      for (const message of crdtMessages) {
        if (message.transportId === transportId)
          continue;
        if (transport.filter(message)) {
          transportBuffer.writeBuffer(message.messageBuffer, false);
        }
      }
      try {
        if (shared && core && transport === coreTransport) {
          const { received, written } = core.flush([], transportBuffer.toBinary());
          reportWrittenByCore(written);
          const reply = await received;
          if (reply.byteLength && transport.onmessage)
            transport.onmessage(reply);
        } else {
          await transport.send(transportBuffer.toBinary());
        }
      } catch (error) {
        console.error(`[ecs] ${transport.type} transport failed to send:`, error);
      }
    }
  }
  function addTransport(transport) {
    const id = transports.push(transport) - 1;
    const firstRenderer = sendOrder.findIndex((entry) => entry.transport.type === "renderer");
    if (transport.type === "renderer" || firstRenderer === -1)
      sendOrder.push({ transport, id });
    else
      sendOrder.splice(firstRenderer, 0, { transport, id });
    transport.onmessage = parseChunkMessage(id);
    const offered2 = transport.core;
    if (!core && offered2 && acceptNativeCore && offered2.builtWith && offered2.force) {
      core = offered2;
      coreTransport = transport;
      offered2.builtWith(builtWith);
      engine6.useNativeCore(core);
      if (core.receiving) {
        receiving = core.receiving;
        coreTransportId = id;
        receiving.start(networkEntity, syncComponents);
        if (receivedMessages.length)
          receiving.mark(receivedMessages.length);
      }
    }
  }
  return {
    sendMessages,
    receiveMessages,
    addTransport
  };
}

// node_modules/@dcl/ecs/dist/serialization/crdt/network/utils.js
function isNetworkMessage(message) {
  return [
    CrdtMessageType.DELETE_COMPONENT_NETWORK,
    CrdtMessageType.DELETE_ENTITY_NETWORK,
    CrdtMessageType.PUT_COMPONENT_NETWORK
  ].includes(message.type);
}
function networkMessageToLocal(message, localEntityId, buffer2, destinationBuffer) {
  const offset = buffer2.currentWriteOffset();
  if (message.type === CrdtMessageType.PUT_COMPONENT_NETWORK) {
    PutComponentOperation.write(localEntityId, message.timestamp, message.componentId, message.data, buffer2);
  } else if (message.type === CrdtMessageType.DELETE_COMPONENT_NETWORK) {
    DeleteComponent.write(localEntityId, message.componentId, message.timestamp, buffer2);
  } else if (message.type === CrdtMessageType.DELETE_ENTITY_NETWORK) {
    DeleteEntity.write(localEntityId, buffer2);
  }
  destinationBuffer.writeBuffer(buffer2.buffer().subarray(offset, buffer2.currentWriteOffset()), false);
}
function localMessageToNetwork(message, network, buffer2, destinationBuffer) {
  const offset = buffer2.currentWriteOffset();
  if (message.type === CrdtMessageType.PUT_COMPONENT) {
    PutNetworkComponentOperation.write(network.entityId, message.timestamp, message.componentId, network.networkId, message.data, buffer2);
  } else if (message.type === CrdtMessageType.DELETE_COMPONENT) {
    DeleteComponentNetwork.write(network.entityId, message.componentId, message.timestamp, network.networkId, buffer2);
  } else if (message.type === CrdtMessageType.DELETE_ENTITY) {
    DeleteEntityNetwork.write(network.entityId, network.networkId, buffer2);
  }
  destinationBuffer.writeBuffer(buffer2.buffer().subarray(offset, buffer2.currentWriteOffset()), false);
}
var buffer = new ReadWriteByteBuffer();
function fixTransformParent(message, transformValue, parent) {
  buffer.resetBuffer();
  let transform = transformValue;
  if (!transform && "data" in message) {
    transform = TransformSchema.deserialize(new ReadWriteByteBuffer(message.data));
  }
  if (!transform)
    throw new Error("Invalid parent transform");
  const newTransform = { ...transform, parent };
  TransformSchema.serialize(newTransform, buffer);
  return buffer.toBinary();
}

// node_modules/@dcl/ecs/dist/systems/crdt/index.js
var LIVEKIT_MAX_SIZE = 12;
function crdtSceneSystem(engine6, onProcessEntityComponentChange, acceptNativeCore = false, builtWith) {
  if (builtWith?.authoritativePuts) {
    return authoritativeCrdtSceneSystem(engine6, onProcessEntityComponentChange, acceptNativeCore, builtWith);
  }
  const transports = [];
  let core;
  let coreTransport;
  let receiving;
  let coreTransportId = 0;
  const NetworkEntity2 = NetworkEntity(engine6);
  const NetworkParent2 = NetworkParent(engine6);
  const Transform5 = Transform3(engine6);
  const syncComponents = componentNumberFromName("core-schema::Sync-Components");
  const receivedMessages = [];
  const broadcastMessages = [];
  function readChunkMessage(chunkMessage, transportId, messages) {
    const buffer2 = new ReadWriteByteBuffer(chunkMessage);
    let header;
    while (header = CrdtMessageProtocol.getHeader(buffer2)) {
      const offset = buffer2.currentReadOffset();
      let message = void 0;
      if (header.type === CrdtMessageType.DELETE_COMPONENT) {
        message = DeleteComponent.read(buffer2);
      } else if (header.type === CrdtMessageType.DELETE_COMPONENT_NETWORK) {
        message = DeleteComponentNetwork.read(buffer2);
      } else if (header.type === CrdtMessageType.PUT_COMPONENT) {
        message = PutComponentOperation.read(buffer2);
      } else if (header.type === CrdtMessageType.PUT_COMPONENT_NETWORK) {
        message = PutNetworkComponentOperation.read(buffer2);
      } else if (header.type === CrdtMessageType.DELETE_ENTITY) {
        message = DeleteEntity.read(buffer2);
      } else if (header.type === CrdtMessageType.DELETE_ENTITY_NETWORK) {
        message = DeleteEntityNetwork.read(buffer2);
      } else if (header.type === CrdtMessageType.APPEND_VALUE) {
        message = AppendValueOperation.read(buffer2);
      } else {
        buffer2.incrementReadOffset(header.length);
      }
      if (message) {
        messages.push({
          ...message,
          transportId,
          messageBuffer: buffer2.buffer().subarray(offset, buffer2.currentReadOffset())
        });
      }
    }
  }
  function parseChunkMessage(transportId) {
    return function parseChunkMessage2(chunkMessage) {
      const waiting = receivedMessages.length;
      readChunkMessage(chunkMessage, transportId, receivedMessages);
      if (receiving && receivedMessages.length > waiting)
        receiving.mark(receivedMessages.length - waiting);
    };
  }
  function getMessages(value) {
    const messagesToProcess = value.splice(0, value.length);
    return messagesToProcess;
  }
  function findNetworkId(msg) {
    const hasNetworkId = "networkId" in msg;
    if (hasNetworkId) {
      for (const [entityId, network] of engine6.getEntitiesWith(NetworkEntity2)) {
        if (network.networkId === msg.networkId && network.entityId === msg.entityId) {
          return { entityId, network };
        }
      }
    }
    return { entityId: msg.entityId };
  }
  function isTrustedForReservedEntities(transportId) {
    return transportId !== void 0 && !!transports[transportId]?.allowReservedEntities;
  }
  async function receiveMessages() {
    const entitiesShouldBeCleaned = [];
    if (receiving) {
      const alone = transports.every((transport) => transport === coreTransport || transport.type === "network");
      const handedBack = [];
      for (let next = receiving.next(alone); next !== void 0; next = receiving.next(alone)) {
        if (typeof next === "number") {
          for (const msg of receivedMessages.splice(0, next))
            receiveMessage(msg, entitiesShouldBeCleaned);
        } else {
          readChunkMessage(next, coreTransportId, handedBack);
          for (const msg of handedBack.splice(0, handedBack.length))
            receiveMessage(msg, entitiesShouldBeCleaned);
        }
      }
    }
    for (const msg of getMessages(receivedMessages))
      receiveMessage(msg, entitiesShouldBeCleaned);
    for (const entity of entitiesShouldBeCleaned) {
      for (const definition of engine6.componentsIter()) {
        definition.entityDeleted(entity, true);
      }
      engine6.entityContainer.updateRemovedEntity(entity);
      receiving?.removed(entity);
      if (entity > MAX_U16)
        core?.input?.deleted();
      onProcessEntityComponentChange && onProcessEntityComponentChange(entity, CrdtMessageType.DELETE_ENTITY);
    }
  }
  function receiveMessage(msg, entitiesShouldBeCleaned) {
    let { entityId, network } = findNetworkId(msg);
    if (isNetworkMessage(msg) && !network) {
      entityId = engine6.addEntity();
      network = { entityId: msg.entityId, networkId: msg.networkId };
      NetworkEntity2.createOrReplace(entityId, network);
    }
    if (msg.type === CrdtMessageType.DELETE_ENTITY || msg.type === CrdtMessageType.DELETE_ENTITY_NETWORK) {
      const isReserved = engine6.entityContainer.getEntityState(entityId) === EntityState.Reserved;
      if (isReserved && !isTrustedForReservedEntities(msg.transportId))
        return;
      entitiesShouldBeCleaned.push(entityId);
      broadcastMessages.push(msg);
    } else {
      const entityState = engine6.entityContainer.getEntityState(entityId);
      if (entityState === EntityState.Removed)
        return;
      if (entityState === EntityState.Reserved && !isTrustedForReservedEntities(msg.transportId))
        return;
      if (entityState === EntityState.Unknown) {
        engine6.entityContainer.updateUsedEntity(entityId);
        if (entityId > MAX_U16)
          core?.input?.deleted();
      }
      if (entityState !== EntityState.Reserved || isTrustedForReservedEntities(coreTransportId)) {
        receiving?.used(entityId);
      }
      const component = engine6.getComponentOrNull(msg.componentId);
      if (component) {
        if (msg.type === CrdtMessageType.PUT_COMPONENT && component.componentId === Transform5.componentId && NetworkEntity2.has(entityId) && NetworkParent2.has(entityId)) {
          msg.data = fixTransformParent(msg);
        }
        const [conflictMessage, value] = component.updateFromCrdt({ ...msg, entityId });
        if (!conflictMessage) {
          broadcastMessages.push(msg);
          onProcessEntityComponentChange && onProcessEntityComponentChange(entityId, msg.type, component, value);
        }
      } else {
        broadcastMessages.push(msg);
      }
    }
  }
  function coreSendsAlone() {
    if (!core || transports.length !== 1)
      return false;
    for (const _ of NetworkEntity2.iterator())
      return false;
    return true;
  }
  function entitiesSharedWithPeers() {
    if (!core || transports.some((transport) => transport !== coreTransport && transport.type !== "network")) {
      return void 0;
    }
    const shared = /* @__PURE__ */ new Set();
    for (const [entity] of NetworkEntity2.iterator())
      shared.add(entity);
    const SyncComponents2 = engine6.getComponentOrNull(syncComponents);
    if (SyncComponents2)
      for (const [entity] of SyncComponents2.iterator())
        shared.add(entity);
    return shared;
  }
  const { components, changed, remaining, offered, coreWrites, tellPending, quiet } = listedComponents(engine6);
  function reportWrittenByCore(written) {
    if (!onProcessEntityComponentChange)
      return;
    for (let at = 0; at < written.length; at += 3) {
      const component = engine6.getComponentOrNull(written[at]);
      const entity = written[at + 1];
      if (!component)
        continue;
      if (written[at + 2]) {
        onProcessEntityComponentChange(entity, CrdtMessageType.PUT_COMPONENT, component, component.get(entity));
      } else {
        onProcessEntityComponentChange(entity, CrdtMessageType.DELETE_COMPONENT, component, void 0);
      }
    }
  }
  function holdCoreChanges(core2) {
    let written = core2.hold();
    reportWrittenByCore(written);
    while (written.length > 0) {
      written = core2.hold(true);
      reportWrittenByCore(written);
    }
  }
  async function sendMessagesThroughCore(core2, entitiesDeletedThisTick) {
    getMessages(broadcastMessages);
    const transport = coreTransport;
    const buffer2 = new ReadWriteByteBuffer();
    if (core2.hold)
      holdCoreChanges(core2);
    let list = components();
    let reached;
    for (let at = 0; at < list.length; at++) {
      const entry = list[at];
      if (entry.written ?? offered(entry, core2))
        continue;
      const component = entry.component;
      const updates = component.getCrdtUpdates();
      for (const message of updates) {
        if (transport.filter(message)) {
          if (message.type === CrdtMessageType.PUT_COMPONENT) {
            PutComponentOperation.write(message.entityId, message.timestamp, message.componentId, message.data, buffer2);
          } else if (message.type === CrdtMessageType.DELETE_COMPONENT) {
            DeleteComponent.write(message.entityId, component.componentId, message.timestamp, buffer2);
          } else if (message.type === CrdtMessageType.APPEND_VALUE) {
            AppendValueOperation.write(message.entityId, message.timestamp, message.componentId, message.data, buffer2);
          }
        }
        if (onProcessEntityComponentChange) {
          const rawValue = message.type === CrdtMessageType.PUT_COMPONENT || message.type === CrdtMessageType.APPEND_VALUE ? component.get(message.entityId) : void 0;
          onProcessEntityComponentChange(message.entityId, message.type, component, rawValue);
        }
      }
      if (!quiet(entry, updates) && changed()) {
        list = remaining(list, at, reached ?? (reached = /* @__PURE__ */ new Set()));
        at = -1;
      }
    }
    const { received, written } = core2.flush(entitiesDeletedThisTick, buffer2.toBinary());
    reportWrittenByCore(written);
    if (onProcessEntityComponentChange) {
      for (const entityId of entitiesDeletedThisTick) {
        onProcessEntityComponentChange(entityId, CrdtMessageType.DELETE_ENTITY);
      }
    }
    const reply = await received;
    if (reply.byteLength && transport.onmessage)
      transport.onmessage(reply);
  }
  async function sendMessages(entitiesDeletedThisTick) {
    if (core && coreSendsAlone()) {
      return sendMessagesThroughCore(core, entitiesDeletedThisTick);
    }
    const shared = entitiesSharedWithPeers();
    const crdtMessages = getMessages(broadcastMessages);
    const buffer2 = new ReadWriteByteBuffer();
    const holds = shared !== void 0 && core?.hold !== void 0;
    let list = components();
    let reached;
    let told = core ? tellPending(core, holds) : 0;
    for (let at = 0; at < list.length; at++) {
      const entry = list[at];
      if (told !== 0 && entry.told !== told && (entry.written ?? coreWrites(entry)))
        continue;
      const component = entry.component;
      const updates = component.getCrdtUpdates(shared);
      let ran = !quiet(entry, updates);
      for (const message of updates) {
        const offset = buffer2.currentWriteOffset();
        if (transports.some((t) => t.filter(message))) {
          if (message.type === CrdtMessageType.PUT_COMPONENT) {
            PutComponentOperation.write(message.entityId, message.timestamp, message.componentId, message.data, buffer2);
          } else if (message.type === CrdtMessageType.DELETE_COMPONENT) {
            DeleteComponent.write(message.entityId, component.componentId, message.timestamp, buffer2);
          } else if (message.type === CrdtMessageType.APPEND_VALUE) {
            AppendValueOperation.write(message.entityId, message.timestamp, message.componentId, message.data, buffer2);
          }
          crdtMessages.push({
            ...message,
            messageBuffer: buffer2.buffer().subarray(offset, buffer2.currentWriteOffset())
          });
        }
        if (onProcessEntityComponentChange) {
          const rawValue = message.type === CrdtMessageType.PUT_COMPONENT || message.type === CrdtMessageType.APPEND_VALUE ? component.get(message.entityId) : void 0;
          onProcessEntityComponentChange(message.entityId, message.type, component, rawValue);
        }
      }
      if (holds && (entry.written ?? offered(entry, core))) {
        reportWrittenByCore(core.hold(false, entry.id));
        ran = true;
      }
      if (ran) {
        if (changed()) {
          list = remaining(list, at, reached ?? (reached = /* @__PURE__ */ new Set()));
          at = -1;
        }
        if (told !== 0)
          told = tellPending(core, false);
      }
    }
    for (const entityId of entitiesDeletedThisTick) {
      const offset = buffer2.currentWriteOffset();
      DeleteEntity.write(entityId, buffer2);
      crdtMessages.push({
        type: CrdtMessageType.DELETE_ENTITY,
        entityId,
        messageBuffer: buffer2.buffer().subarray(offset, buffer2.currentWriteOffset())
      });
      onProcessEntityComponentChange && onProcessEntityComponentChange(entityId, CrdtMessageType.DELETE_ENTITY);
    }
    const transportBuffer = new ReadWriteByteBuffer();
    for (const index in transports) {
      const __NetworkMessagesBuffer = [];
      const transportIndex = Number(index);
      const transport = transports[transportIndex];
      const isRendererTransport = transport.type === "renderer";
      const isNetworkTransport = transport.type === "network";
      transportBuffer.resetBuffer();
      const buffer3 = new ReadWriteByteBuffer();
      for (const message2 of crdtMessages) {
        if (message2.transportId === transportIndex)
          continue;
        if (!transport.filter(message2))
          continue;
        const currentBufferSize = transportBuffer.currentWriteOffset();
        const messageSize = message2.messageBuffer.byteLength;
        if (isNetworkTransport && (currentBufferSize + messageSize) / 1024 > LIVEKIT_MAX_SIZE) {
          if (currentBufferSize > 0) {
            __NetworkMessagesBuffer.push(transportBuffer.toCopiedBinary());
            transportBuffer.resetBuffer();
          }
          if (messageSize / 1024 > LIVEKIT_MAX_SIZE) {
            console.error(`Message too large (${messageSize} bytes), skipping message for entity ${message2.entityId}`);
            continue;
          }
        }
        const { entityId } = findNetworkId(message2);
        const transformNeedsFix = "componentId" in message2 && message2.componentId === Transform5.componentId && Transform5.has(entityId) && NetworkParent2.has(entityId) && NetworkEntity2.has(entityId);
        if (isRendererTransport && message2.type === CrdtMessageType.PUT_COMPONENT && transformNeedsFix) {
          const parent = findNetworkId(NetworkParent2.get(entityId));
          const transformData = fixTransformParent(message2, Transform5.get(entityId), parent.entityId);
          const offset = buffer3.currentWriteOffset();
          PutComponentOperation.write(entityId, message2.timestamp, message2.componentId, transformData, buffer3);
          transportBuffer.writeBuffer(buffer3.buffer().subarray(offset, buffer3.currentWriteOffset()), false);
          continue;
        }
        if (isRendererTransport && isNetworkMessage(message2)) {
          let transformData = "data" in message2 ? message2.data : new Uint8Array();
          if (transformNeedsFix) {
            const parent = findNetworkId(NetworkParent2.get(entityId));
            transformData = fixTransformParent(message2, Transform5.get(entityId), parent.entityId);
          }
          networkMessageToLocal({ ...message2, data: transformData }, entityId, buffer3, transportBuffer);
          continue;
        }
        if (isNetworkTransport && !isNetworkMessage(message2)) {
          const networkData = NetworkEntity2.getOrNull(message2.entityId);
          if (networkData) {
            localMessageToNetwork(message2, networkData, buffer3, transportBuffer);
            continue;
          }
        }
        transportBuffer.writeBuffer(message2.messageBuffer, false);
      }
      if (isNetworkTransport && transportBuffer.currentWriteOffset()) {
        __NetworkMessagesBuffer.push(transportBuffer.toBinary());
      }
      const message = isNetworkTransport ? __NetworkMessagesBuffer : transportBuffer.toBinary();
      if (shared && core && transport === coreTransport) {
        const { received, written } = core.flush([], message);
        reportWrittenByCore(written);
        const reply = await received;
        if (reply.byteLength && transport.onmessage)
          transport.onmessage(reply);
      } else {
        await transport.send(message);
      }
    }
  }
  function addTransport(transport) {
    const id = transports.push(transport) - 1;
    transport.onmessage = parseChunkMessage(id);
    if (!core && transport.core && acceptNativeCore) {
      core = transport.core;
      coreTransport = transport;
      engine6.useNativeCore(core);
      if (core.receiving) {
        receiving = core.receiving;
        coreTransportId = id;
        receiving.start(NetworkEntity2.componentId, syncComponents);
        if (receivedMessages.length)
          receiving.mark(receivedMessages.length);
      }
    }
  }
  return {
    sendMessages,
    receiveMessages,
    addTransport
  };
}

// node_modules/@dcl/ecs/dist/engine/systems.js
var SYSTEMS_REGULAR_PRIORITY = 1e5;
function SystemContainer() {
  const systems = [];
  function sort() {
    systems.sort((a, b) => b.priority - a.priority);
  }
  function add2(fn, priority, name) {
    const systemName = name ?? fn.name;
    if (systems.find((item) => item.fn === fn)) {
      throw new Error(`System ${JSON.stringify(systemName)} already added to the engine`);
    }
    systems.push({
      fn,
      priority,
      name: systemName
    });
    sort();
  }
  function remove(selector) {
    let index = -1;
    if (typeof selector === "string") {
      index = systems.findIndex((item) => item.name === selector);
    } else {
      index = systems.findIndex((item) => item.fn === selector);
    }
    if (index === -1) {
      return false;
    }
    systems.splice(index, 1);
    sort();
    return true;
  }
  return {
    add: add2,
    remove,
    getSystems() {
      return systems;
    }
  };
}

// node_modules/@dcl/ecs/dist/engine/grow-only-value-set-component-definition.js
var emptyReadonlySet = freezeSet(/* @__PURE__ */ new Set());
var __GLOBAL_ENTITY2 = "__GLOBAL_ENTITY";
function frozenError() {
  throw new Error("The set is frozen");
}
function freezeSet(set) {
  ;
  set.add = frozenError;
  set.clear = frozenError;
  return set;
}
function sortByTimestamp(a, b) {
  return a.timestamp - b.timestamp;
}
function createValueSetComponentDefinitionFromSchema(componentName, componentId, schema, options) {
  const data = /* @__PURE__ */ new Map();
  const dirtyIterator = /* @__PURE__ */ new Set();
  const queuedCommands = [];
  const onChangeCallbacks = /* @__PURE__ */ new Map();
  const validateCallbacks = /* @__PURE__ */ new Map();
  let core;
  let input;
  function shouldSort(row) {
    const len = row.raw.length;
    if (len > 1 && row.raw[len - 1].timestamp <= row.raw[len - 2].timestamp) {
      return true;
    }
    return false;
  }
  function gotUpdated(entity) {
    const row = data.get(entity);
    if (row) {
      if (shouldSort(row)) {
        row.raw.sort(sortByTimestamp);
      }
      while (row.raw.length > options.maxElements) {
        row.raw.shift();
      }
      const frozenSet = freezeSet(new Set(row?.raw.map(($) => $.value)));
      row.frozenSet = frozenSet;
      return frozenSet;
    } else {
      return emptyReadonlySet;
    }
  }
  function append(entity, value) {
    let row = data.get(entity);
    if (!row) {
      row = { raw: [], frozenSet: emptyReadonlySet };
      data.set(entity, row);
    }
    const usedValue = schema.extend ? schema.extend(value) : value;
    const timestamp = options.timestampFunction(usedValue);
    if (__DEV__) {
      Object.freeze(usedValue);
    }
    row.raw.push({ value: usedValue, timestamp });
    input?.result(entity, usedValue);
    return { set: gotUpdated(entity), value: usedValue };
  }
  const ret = {
    get componentId() {
      return componentId;
    },
    get componentName() {
      return componentName;
    },
    get componentType() {
      return 1;
    },
    schema,
    has(entity) {
      return data.has(entity);
    },
    entityDeleted(entity) {
      data.delete(entity);
      input?.deleted(entity);
    },
    get(entity) {
      const values = data.get(entity);
      if (values) {
        return values.frozenSet;
      } else {
        return emptyReadonlySet;
      }
    },
    addValue(entity, rawValue) {
      const { set, value } = append(entity, rawValue);
      dirtyIterator.add(entity);
      const buf = new ReadWriteByteBuffer();
      schema.serialize(value, buf);
      queuedCommands.push({
        componentId,
        data: buf.toBinary(),
        entityId: entity,
        timestamp: 0,
        type: CrdtMessageType.APPEND_VALUE
      });
      return set;
    },
    *iterator() {
      for (const [entity, component] of data) {
        yield [entity, component.frozenSet];
      }
    },
    *dirtyIterator() {
      for (const entity of dirtyIterator) {
        yield entity;
      }
    },
    getCrdtUpdates() {
      dirtyIterator.clear();
      return queuedCommands.splice(0, queuedCommands.length);
    },
    updateFromCrdt(_body) {
      if (_body.type === CrdtMessageType.APPEND_VALUE) {
        const buf = new ReadWriteByteBuffer(_body.data);
        const { value } = append(_body.entityId, schema.deserialize(buf));
        return [null, value];
      }
      return [null, void 0];
    },
    dumpCrdtStateToBuffer: function(buffer2, filterEntity) {
      for (const [entity, { raw }] of data) {
        if (filterEntity && !filterEntity(entity))
          continue;
        for (const it of raw) {
          const buf = new ReadWriteByteBuffer();
          schema.serialize(it.value, buf);
          AppendValueOperation.write(entity, 0, componentId, buf.toBinary(), buffer2);
        }
      }
    },
    onChange(entity, cb) {
      const cbs = onChangeCallbacks.get(entity) ?? [];
      cbs.push(cb);
      onChangeCallbacks.set(entity, cbs);
    },
    __onChangeCallbacks(entity, value) {
      const cbs = onChangeCallbacks.get(entity);
      if (!cbs)
        return;
      for (const cb of cbs) {
        cb(value);
      }
    },
    __dry_run_updateFromCrdt(_body) {
      return ProcessMessageResultType.StateUpdatedData;
    },
    validateBeforeChange(entityOrCb, cb) {
      if (arguments.length === 1) {
        validateCallbacks.set(__GLOBAL_ENTITY2, entityOrCb);
      } else {
        if (cb) {
          validateCallbacks.set(entityOrCb, cb);
        }
      }
    },
    __run_validateBeforeChange(entity, newValue, senderAddress, createdBy) {
      const cb = entity && validateCallbacks.get(entity);
      const globalCb = validateCallbacks.get(__GLOBAL_ENTITY2);
      const currentValue = [...this.get(entity).values()];
      const value = { entity, currentValue, newValue, senderAddress, createdBy };
      const globalResult = globalCb?.(value) ?? true;
      const entityResult = (globalResult && cb?.(value)) ?? true;
      return globalResult && entityResult;
    },
    getCrdtState(entity) {
      const row = data.get(entity);
      if (!row || row.raw.length === 0) {
        return null;
      }
      return null;
    },
    __forceUpdateFromCrdt(_msg) {
      return [null, void 0];
    },
    __useNativeCore(offered) {
      const description = schema.jsonSchema;
      if (!input && offered.input && description.protocolBuffer === "PBPointerEventsResult") {
        core = offered;
        input = offered.input;
        for (const [entity, row] of data) {
          for (const it of row.raw)
            input.result(entity, it.value);
        }
      }
      return false;
    },
    __nativeCore() {
      return core;
    }
  };
  return ret;
}

// node_modules/@dcl/ecs/dist/engine/input.js
var InputStateUpdateSystemPriority = 1 << 20;

// node_modules/@dcl/ecs/dist/engine/component.js
var ComponentType;
(function(ComponentType2) {
  ComponentType2[ComponentType2["LastWriteWinElementSet"] = 0] = "LastWriteWinElementSet";
  ComponentType2[ComponentType2["GrowOnlyValueSet"] = 1] = "GrowOnlyValueSet";
})(ComponentType || (ComponentType = {}));

// node_modules/@dcl/ecs/dist/engine/index.js
var NAMED_STATIC_ENTITIES = 3;
function preEngine(options, builtWith) {
  const entityContainer = options?.entityContainer ?? createEntityContainer();
  const componentsDefinition = /* @__PURE__ */ new Map();
  const systems = SystemContainer();
  let sealed = false;
  let nativeCore;
  let componentsChanges = 0;
  function useNativeCore(core) {
    nativeCore = core;
    for (const component of componentsDefinition.values()) {
      component.__useNativeCore?.(core);
    }
  }
  function addSystem(fn, priority = SYSTEMS_REGULAR_PRIORITY, name) {
    systems.add(fn, priority, name);
  }
  function removeSystem(selector) {
    return systems.remove(selector);
  }
  function addEntity() {
    const entity = entityContainer.generateEntity();
    return entity;
  }
  function removeEntity(entity) {
    const [entityNumber] = EntityUtils.fromEntityId(entity);
    const isAvatarEntity = entityNumber >= NAMED_STATIC_ENTITIES && entityContainer.getEntityState(entity) === EntityState.Reserved;
    const released = entityContainer.removeEntity(entity);
    nativeCore?.receiving?.removed(entity);
    if (isAvatarEntity)
      return released;
    if (nativeCore?.input && entity > MAX_U16 && entityContainer.getEntityState(entity) === EntityState.Removed) {
      nativeCore.input.deleted();
    }
    for (const [, component] of componentsDefinition) {
      if (component.componentName === "core-schema::Network-Entity")
        continue;
      component.entityDeleted(entity, true);
    }
    return released;
  }
  function removeEntityWithChildren2(entity) {
    return removeEntityWithChildren({ removeEntity, defineComponentFromSchema, getEntitiesWith, defineComponent }, entity);
  }
  function registerComponentDefinition(componentName, component) {
    if (sealed)
      throw new Error("Engine is already sealed. No components can be added at this stage");
    const componentId = componentNumberFromName(componentName);
    const prev = componentsDefinition.get(componentId);
    if (prev) {
      throw new Error(`Component number ${componentId} was already registered.`);
    }
    if (component.componentName !== componentName) {
      throw new Error(`Component name doesn't match componentDefinition.componentName ${componentName} != ${component.componentName}`);
    }
    if (component.componentId !== componentId) {
      throw new Error(`Component number doesn't match componentDefinition.componentId ${componentId} != ${component.componentId}`);
    }
    componentsDefinition.set(componentId, component);
    componentsChanges += 1;
    return component;
  }
  function defineComponentFromSchema(componentName, schema) {
    const componentId = componentNumberFromName(componentName);
    const prev = componentsDefinition.get(componentId);
    if (prev) {
      return prev;
    }
    if (sealed)
      throw new Error("Engine is already sealed. No components can be added at this stage");
    const newComponent = createComponentDefinitionFromSchema(componentName, componentId, schema, builtWith);
    componentsDefinition.set(componentId, newComponent);
    componentsChanges += 1;
    if (nativeCore)
      newComponent.__useNativeCore?.(nativeCore);
    return newComponent;
  }
  function defineValueSetComponentFromSchema(componentName, schema, options2) {
    const componentId = componentNumberFromName(componentName);
    const prev = componentsDefinition.get(componentId);
    if (prev) {
      return prev;
    }
    if (sealed)
      throw new Error("Engine is already sealed. No components can be added at this stage");
    const newComponent = createValueSetComponentDefinitionFromSchema(componentName, componentId, schema, options2);
    componentsDefinition.set(componentId, newComponent);
    componentsChanges += 1;
    if (nativeCore)
      newComponent.__useNativeCore?.(nativeCore);
    return newComponent;
  }
  function defineComponent(componentName, mapSpec, constructorDefault) {
    const componentId = componentNumberFromName(componentName);
    const prev = componentsDefinition.get(componentId);
    if (prev) {
      return prev;
    }
    if (sealed)
      throw new Error("Engine is already sealed. No components can be added at this stage");
    const schemaSpec = Schemas2.Map(mapSpec, constructorDefault);
    const def2 = createComponentDefinitionFromSchema(componentName, componentId, schemaSpec, builtWith);
    const newComponent = {
      ...def2,
      create(entity, val) {
        return def2.create(entity, val);
      },
      createOrReplace(entity, val) {
        return def2.createOrReplace(entity, val);
      }
    };
    componentsDefinition.set(componentId, newComponent);
    componentsChanges += 1;
    if (nativeCore?.store)
      newComponent.__useNativeCore?.(nativeCore);
    return newComponent;
  }
  function getComponent(componentIdOrName) {
    const componentId = typeof componentIdOrName === "number" ? componentIdOrName : componentNumberFromName(componentIdOrName);
    const component = componentsDefinition.get(componentId);
    if (!component) {
      throw new Error(`Component ${componentIdOrName} not found. You need to declare the components at the beginnig of the engine declaration`);
    }
    return component;
  }
  function getComponentOrNull(componentIdOrName) {
    const componentId = typeof componentIdOrName === "number" ? componentIdOrName : componentNumberFromName(componentIdOrName);
    return componentsDefinition.get(componentId) ?? /* istanbul ignore next */
    null;
  }
  function* iterateEntitiesWith(...components) {
    for (const [entity, ...groupComp] of getComponentDefGroup(...components)) {
      yield [entity, ...groupComp.map((c) => c.get(entity))];
    }
  }
  function getEntitiesWith(...components) {
    const native = nativeCore?.store?.query(components);
    if (native)
      return native;
    return iterateEntitiesWith(...components);
  }
  let nameComponent;
  function getEntityOrNullByName(value) {
    if (!nameComponent || componentsDefinition.get(nameComponent.componentId) !== nameComponent) {
      nameComponent = Name({ defineComponent });
    }
    const NameComponent = nameComponent;
    const found = nativeCore?.store?.first?.(NameComponent, "value", value);
    if (found !== void 0)
      return found;
    for (const [entity, name] of getEntitiesWith(NameComponent)) {
      if (name.value === value)
        return entity;
    }
    return null;
  }
  function getEntityByName(value) {
    const entity = getEntityOrNullByName(value);
    return entity;
  }
  function* getEntitiesByTag(tagName) {
    const TagComponent = Tags({ defineComponent });
    for (const [entity, component] of getEntitiesWith(TagComponent)) {
      if (entity !== 0 && component.tags?.some((tag) => tag === tagName)) {
        yield entity;
      }
    }
  }
  function* getComponentDefGroup(...args) {
    const [firstComponentDef, ...componentDefinitions] = args;
    for (const [entity] of firstComponentDef.iterator()) {
      let matches = true;
      for (const componentDef of componentDefinitions) {
        if (!componentDef.has(entity)) {
          matches = false;
          break;
        }
      }
      if (matches) {
        yield [entity, ...args];
      }
    }
  }
  function getSystems() {
    return systems.getSystems();
  }
  function componentsIter() {
    return componentsDefinition.values();
  }
  function removeComponentDefinition(componentIdOrName) {
    if (sealed)
      throw new Error("Engine is already sealed. No components can be removed at this stage");
    const componentId = typeof componentIdOrName === "number" ? componentIdOrName : componentNumberFromName(componentIdOrName);
    componentsDefinition.delete(componentId);
    componentsChanges += 1;
  }
  Transform3({ defineComponentFromSchema });
  function seal() {
    if (!sealed) {
      sealed = true;
    }
  }
  return {
    addEntity,
    removeEntity,
    removeEntityWithChildren: removeEntityWithChildren2,
    addSystem,
    getSystems,
    removeSystem,
    defineComponent,
    defineComponentFromSchema,
    defineValueSetComponentFromSchema,
    getEntitiesWith,
    getComponent,
    getComponentOrNull,
    getEntityOrNullByName,
    getEntityByName,
    getEntitiesByTag,
    removeComponentDefinition,
    registerComponentDefinition,
    entityContainer,
    componentsIter,
    seal,
    useNativeCore,
    componentsVersion: () => componentsChanges
  };
}
function Engine(options, builtWith) {
  const partialEngine = preEngine(options, builtWith);
  const onChangeFunction = (entity, operation, component, componentValue) => {
    if (operation === CrdtMessageType.DELETE_ENTITY) {
      for (const component2 of partialEngine.componentsIter()) {
        component2?.__onChangeCallbacks(entity, void 0);
      }
    } else {
      component?.__onChangeCallbacks(entity, componentValue);
    }
    return options?.onChangeFunction(entity, operation, component, componentValue);
  };
  const crdtSystem = crdtSceneSystem(partialEngine, onChangeFunction, !options?.onChangeFunction, builtWith);
  async function update(dt) {
    await crdtSystem.receiveMessages();
    for (const system of partialEngine.getSystems()) {
      const ret = system.fn(dt);
      checkNotThenable(ret, `A system (${system.name || "anonymous"}) returned a thenable. Systems cannot be async functions. Documentation: https://dcl.gg/sdk/sync-systems`);
    }
    const deletedEntites = partialEngine.entityContainer.releaseRemovedEntities();
    await crdtSystem.sendMessages(deletedEntites);
  }
  const engineInstance = {
    _id: Date.now(),
    addEntity: partialEngine.addEntity,
    removeEntity: partialEngine.removeEntity,
    removeEntityWithChildren: partialEngine.removeEntityWithChildren,
    addSystem: partialEngine.addSystem,
    removeSystem: partialEngine.removeSystem,
    defineComponent: partialEngine.defineComponent,
    defineComponentFromSchema: partialEngine.defineComponentFromSchema,
    defineValueSetComponentFromSchema: partialEngine.defineValueSetComponentFromSchema,
    registerComponentDefinition: partialEngine.registerComponentDefinition,
    getEntitiesWith: partialEngine.getEntitiesWith,
    getComponent: partialEngine.getComponent,
    getComponentOrNull: partialEngine.getComponentOrNull,
    removeComponentDefinition: partialEngine.removeComponentDefinition,
    componentsIter: partialEngine.componentsIter,
    seal: partialEngine.seal,
    getEntityOrNullByName: partialEngine.getEntityOrNullByName,
    getEntityByName: partialEngine.getEntityByName,
    getEntitiesByTag: partialEngine.getEntitiesByTag,
    update,
    RootEntity: 0,
    PlayerEntity: 1,
    CameraEntity: 2,
    // Delegated, not aliased. A detached `entityContainer.getEntityState` reference binds
    // `this` to the engine, so a custom IEntityContainer that uses `this` silently reports the
    // wrong state through the public API while the engine itself, which calls the container
    // directly, reports the right one. Harmless for the built-in closure-based container, but
    // removeEntity now classifies through getEntityState, so the two must never diverge.
    getEntityState: (entity) => partialEngine.entityContainer.getEntityState(entity),
    addTransport: crdtSystem.addTransport,
    entityContainer: partialEngine.entityContainer
  };
  return engineInstance;
}

// node_modules/@dcl/ecs/dist/runtime/globals.js
function getGlobal(key2) {
  return globalThis[key2];
}
function setGlobalPolyfill(key2, value) {
  ;
  globalThis[key2] = globalThis[key2] ?? value;
}

// node_modules/@dcl/ecs/dist/systems/tween.js
var cacheTween = /* @__PURE__ */ new Map();
function createTweenSystem(engine6) {
  if (cacheTween.has(engine6._id)) {
    return cacheTween.get(engine6._id);
  }
  const Tween5 = Tween4(engine6);
  const TweenState2 = TweenState(engine6);
  const TweenSequence3 = TweenSequence2(engine6);
  const cache = /* @__PURE__ */ new Map();
  let native;
  let asker = 0;
  function nativeTween() {
    if (native)
      return native;
    const core = Tween5.__nativeCore?.();
    if (!core?.tween || TweenState2.__nativeCore?.() !== core || TweenSequence3.__nativeCore?.() !== core) {
      return void 0;
    }
    const number = core.tween.asks(Tween5.componentId, TweenState2.componentId, TweenSequence3.componentId);
    if (number === void 0)
      return void 0;
    asker = number;
    native = core.tween;
    return native;
  }
  const again = /* @__PURE__ */ new Set();
  const told = /* @__PURE__ */ new Set();
  let lookAtAll = false;
  function looked(tween, entity) {
    const record = cache.get(entity);
    if (record?.changed)
      again.add(entity);
    const completed = !!record?.completed;
    if (completed !== told.has(entity)) {
      if (completed)
        told.add(entity);
      else
        told.delete(entity);
      tween.completed(asker, entity, completed);
    }
  }
  function* tweensToLookAt(tween) {
    const touched = tween.look(asker);
    if (touched === true)
      lookAtAll = true;
    if (lookAtAll) {
      again.clear();
      for (const each of engine6.getEntitiesWith(Tween5)) {
        try {
          yield each;
        } finally {
          looked(tween, each[0]);
        }
      }
      lookAtAll = false;
      return;
    }
    if (typeof touched !== "boolean") {
      for (const entity of touched)
        again.add(entity);
    }
    if (again.size === 0)
      return;
    const these = Array.from(again);
    again.clear();
    let at = 0;
    try {
      for (; at < these.length; at++) {
        const entity = these[at];
        if (Tween5.has(entity)) {
          yield [entity, Tween5.get(entity)];
          looked(tween, entity);
        }
      }
    } finally {
      for (; at < these.length; at++)
        again.add(these[at]);
    }
  }
  function isCompleted(entity) {
    if (native) {
      const record = cache.get(entity);
      if (!record || record.completed || record.changed)
        return false;
    }
    const tweenState = TweenState2.getOrNull(entity);
    const tween = Tween5.getOrNull(entity);
    const tweenCache = cache.get(entity);
    if (!tweenState || !tween || !tweenCache)
      return false;
    if (
      // Renderer notified that the tween is completed
      // Only consider it completed if the tween hasn't changed this frame (to avoid false positives after YOYO/sequence processing)
      (tweenState.state === 1 && !tweenCache.changed || tweenChanged(entity) && !tweenCache.changed) && // Avoid sending isCompleted multiple times
      !tweenCache.completed
    ) {
      return true;
    }
    return false;
  }
  function tweenChanged(entity) {
    const currentTween = Tween5.getOrNull(entity);
    const prevTween = cache.get(entity)?.tween;
    if (currentTween && !prevTween || !currentTween && prevTween) {
      return true;
    }
    if (!currentTween || !prevTween)
      return false;
    const core = Tween5.__nativeCore?.();
    if (core)
      return core.differs(Tween5.componentId, entity, prevTween);
    const currentBuff = new ReadWriteByteBuffer();
    Tween5.schema.serialize(currentTween, currentBuff);
    const compareResult = dataCompare(currentBuff.toBinary(), prevTween);
    return compareResult !== 0;
  }
  engine6.addSystem(() => {
    const core = native ?? nativeTween();
    for (const [entity, tween] of core ? tweensToLookAt(core) : engine6.getEntitiesWith(Tween5)) {
      if (tweenChanged(entity)) {
        let written = Tween5.__nativeCore?.()?.bytes(Tween5.componentId, entity);
        if (!written) {
          const buffer2 = new ReadWriteByteBuffer();
          Tween5.schema.serialize(tween, buffer2);
          written = buffer2.toBinary();
        }
        cache.set(entity, {
          tween: written,
          completed: false,
          changed: true
        });
        continue;
      }
      const tweenCache = cache.get(entity);
      if (tweenCache) {
        tweenCache.changed = false;
        if (isCompleted(entity)) {
          tweenCache.completed = true;
        }
      }
    }
  }, Number.NEGATIVE_INFINITY);
  function initializeTweenSequenceSystem() {
    const restartTweens = [];
    function backwardsTween(tween) {
      if (tween.mode?.$case === "move" && tween.mode.move) {
        return { ...tween, mode: { ...tween.mode, move: { start: tween.mode.move.end, end: tween.mode.move.start } } };
      }
      if (tween.mode?.$case === "rotate" && tween.mode.rotate) {
        return {
          ...tween,
          mode: { ...tween.mode, rotate: { start: tween.mode.rotate.end, end: tween.mode.rotate.start } }
        };
      }
      if (tween.mode?.$case === "scale" && tween.mode.scale) {
        return {
          ...tween,
          mode: { ...tween.mode, scale: { start: tween.mode.scale.end, end: tween.mode.scale.start } }
        };
      }
      if (tween.mode?.$case === "textureMove" && tween.mode.textureMove) {
        return {
          ...tween,
          mode: { ...tween.mode, textureMove: { start: tween.mode.textureMove.end, end: tween.mode.textureMove.start } }
        };
      }
      throw new Error("Invalid tween");
    }
    function* completedToLookAt(core) {
      const acting = core.sequences(asker);
      if (acting === false)
        return;
      if (acting === true) {
        for (const each of engine6.getEntitiesWith(Tween5)) {
          try {
            yield each;
          } finally {
            looked(core, each[0]);
          }
        }
        return;
      }
      if (acting.length === 1) {
        const entity = acting[0];
        if (Tween5.has(entity)) {
          try {
            yield [entity, Tween5.get(entity)];
          } finally {
            looked(core, entity);
          }
        }
        return;
      }
      const these = new Set(acting);
      for (const [entity] of Tween5.iterator()) {
        if (!these.has(entity))
          continue;
        try {
          yield [entity, Tween5.get(entity)];
        } finally {
          looked(core, entity);
        }
      }
    }
    engine6.addSystem(() => {
      for (const restart of restartTweens) {
        restart();
      }
      restartTweens.length = 0;
      const core = native ?? nativeTween();
      for (const [entity, tween] of core ? completedToLookAt(core) : engine6.getEntitiesWith(Tween5)) {
        const tweenCache = cache.get(entity);
        if (!tweenCache)
          continue;
        if (tweenCache.completed) {
          const tweenSequence = TweenSequence3.getOrNull(entity);
          if (!tweenSequence)
            continue;
          const { sequence } = tweenSequence;
          if (sequence && sequence.length) {
            const [nextTweenSequence, ...otherTweens] = sequence;
            Tween5.createOrReplace(entity, nextTweenSequence);
            const mutableTweenHelper = TweenSequence3.getMutable(entity);
            mutableTweenHelper.sequence = otherTweens;
            if (tweenSequence.loop === 0) {
              mutableTweenHelper.sequence.push(tween);
            }
            tweenCache.completed = false;
            tweenCache.changed = true;
          } else if (tweenSequence.loop === 1) {
            Tween5.createOrReplace(entity, backwardsTween(tween));
            tweenCache.completed = false;
            tweenCache.changed = true;
          } else if (tweenSequence.loop === 0) {
            Tween5.deleteFrom(entity);
            cache.delete(entity);
            restartTweens.push(() => {
              Tween5.createOrReplace(entity, tween);
            });
          }
        }
      }
    }, Number.NEGATIVE_INFINITY);
  }
  const enableTweenSequenceLogic = getGlobal("ENABLE_SDK_TWEEN_SEQUENCE");
  if (enableTweenSequenceLogic !== false)
    initializeTweenSequenceSystem();
  const tweenSystem2 = {
    // This event is fired only once per tween
    tweenCompleted(entity) {
      const completed = isCompleted(entity);
      if (completed && native)
        again.add(entity);
      return completed;
    }
  };
  cacheTween.set(engine6._id, tweenSystem2);
  return tweenSystem2;
}

// node_modules/@dcl/ecs/dist/systems/pointer-event-collider-checker.js
function pointerEventColliderChecker(engine6) {
  const PointerEvents2 = PointerEvents(engine6);
  const MeshCollider4 = MeshCollider3(engine6);
  const GltfContainer4 = GltfContainer3(engine6);
  const UiTransform2 = UiTransform(engine6);
  const alreadyShownlog = /* @__PURE__ */ new Set();
  let timer = 0;
  function systemChecker(dt) {
    timer += dt;
    if (timer <= 10) {
      return;
    }
    timer = 0;
    for (const [entity] of engine6.getEntitiesWith(PointerEvents2)) {
      if (alreadyShownlog.has(entity))
        continue;
      if (GltfContainer4.has(entity))
        continue;
      if (UiTransform2.has(entity))
        continue;
      const mesh = MeshCollider4.getOrNull(entity);
      if (mesh) {
        if (mesh.collisionMask === void 0 || mesh.collisionMask & 1) {
          continue;
        }
      }
      alreadyShownlog.add(entity);
      console.log(`\u26A0\uFE0F Missing MeshCollider component on entity ${entity}. Add a MeshCollider to the entity so it can be clickeable by the player.
See https://docs.decentraland.org/creator/development-guide/sdk7/colliders/#pointer-blocking`);
    }
  }
  engine6.removeSystem(systemChecker);
  engine6.addSystem(systemChecker);
}

// node_modules/@dcl/ecs/dist/runtime/helpers/timers.js
function createTimers(targetEngine) {
  const timers2 = /* @__PURE__ */ new Map();
  let timerIdCounter = 0;
  let armContext = null;
  function system(dt) {
    const elapsedMs = 1e3 * dt;
    for (const [timerId, timerData] of timers2) {
      timerData.accumulatedTime += elapsedMs;
      if (timerData.accumulatedTime < timerData.interval) {
        continue;
      }
      const residualMs = timerData.recurrent ? timerData.accumulatedTime % timerData.interval : timerData.accumulatedTime - timerData.interval;
      if (timerData.recurrent) {
        timerData.accumulatedTime = residualMs;
      } else {
        timers2.delete(timerId);
      }
      armContext = { accruedMs: elapsedMs - residualMs };
      try {
        timerData.callback();
      } finally {
        armContext = null;
      }
    }
  }
  targetEngine.addSystem(system, Number.MAX_SAFE_INTEGER, "@dcl/ecs/timers");
  function addTimer(callback, interval, recurrent) {
    const timerId = timerIdCounter++;
    let accumulatedTime = 0;
    if (armContext) {
      accumulatedTime = -armContext.accruedMs;
    }
    timers2.set(timerId, { callback, interval, recurrent, accumulatedTime });
    return timerId;
  }
  return {
    setTimeout(callback, ms2) {
      return addTimer(callback, ms2, false);
    },
    clearTimeout(timerId) {
      timers2.delete(timerId);
    },
    setInterval(callback, ms2) {
      return addTimer(callback, ms2, true);
    },
    clearInterval(timerId) {
      timers2.delete(timerId);
    }
  };
}

// node_modules/@dcl/ecs/dist/systems/physics-impulse.js
var KnockbackFalloff;
(function(KnockbackFalloff2) {
  KnockbackFalloff2[KnockbackFalloff2["CONSTANT"] = 0] = "CONSTANT";
  KnockbackFalloff2[KnockbackFalloff2["LINEAR"] = 1] = "LINEAR";
  KnockbackFalloff2[KnockbackFalloff2["INVERSE_SQUARE"] = 2] = "INVERSE_SQUARE";
})(KnockbackFalloff || (KnockbackFalloff = {}));

// node_modules/@dcl/ecs/dist/runtime/initialization/index.js
var engine4 = /* @__PURE__ */ Engine(void 0, { authoritativePuts: true });
var tweenSystem = createTweenSystem(engine4);
var timers = /* @__PURE__ */ createTimers(engine4);
setGlobalPolyfill("setTimeout", timers.setTimeout);
setGlobalPolyfill("clearTimeout", timers.clearTimeout);
setGlobalPolyfill("setInterval", timers.setInterval);
setGlobalPolyfill("clearInterval", timers.clearInterval);
pointerEventColliderChecker(engine4);

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/common/avatar_mask.gen.js
var AvatarMask;
(function(AvatarMask2) {
  AvatarMask2[AvatarMask2["AM_UPPER_BODY"] = 0] = "AM_UPPER_BODY";
})(AvatarMask || (AvatarMask = {}));

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/common/camera_type.gen.js
var CameraType;
(function(CameraType2) {
  CameraType2[CameraType2["CT_FIRST_PERSON"] = 0] = "CT_FIRST_PERSON";
  CameraType2[CameraType2["CT_THIRD_PERSON"] = 1] = "CT_THIRD_PERSON";
  CameraType2[CameraType2["CT_CINEMATIC"] = 2] = "CT_CINEMATIC";
})(CameraType || (CameraType = {}));

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/common/explorer_ui.gen.js
var ExplorerUi;
(function(ExplorerUi2) {
  ExplorerUi2[ExplorerUi2["EU_SETTINGS"] = 0] = "EU_SETTINGS";
  ExplorerUi2[ExplorerUi2["EU_MAP"] = 1] = "EU_MAP";
  ExplorerUi2[ExplorerUi2["EU_BACKPACK"] = 2] = "EU_BACKPACK";
  ExplorerUi2[ExplorerUi2["EU_CAMERA_REEL"] = 3] = "EU_CAMERA_REEL";
  ExplorerUi2[ExplorerUi2["EU_COMMUNITIES"] = 4] = "EU_COMMUNITIES";
  ExplorerUi2[ExplorerUi2["EU_PLACES"] = 5] = "EU_PLACES";
  ExplorerUi2[ExplorerUi2["EU_EVENTS"] = 6] = "EU_EVENTS";
  ExplorerUi2[ExplorerUi2["EU_ITEM_PURCHASE"] = 7] = "EU_ITEM_PURCHASE";
  ExplorerUi2[ExplorerUi2["EU_SHOP"] = 8] = "EU_SHOP";
  ExplorerUi2[ExplorerUi2["EU_SHOP_NAMES"] = 9] = "EU_SHOP_NAMES";
})(ExplorerUi || (ExplorerUi = {}));

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/common/input_action.gen.js
var InputAction;
(function(InputAction3) {
  InputAction3[InputAction3["IA_POINTER"] = 0] = "IA_POINTER";
  InputAction3[InputAction3["IA_PRIMARY"] = 1] = "IA_PRIMARY";
  InputAction3[InputAction3["IA_SECONDARY"] = 2] = "IA_SECONDARY";
  InputAction3[InputAction3["IA_ANY"] = 3] = "IA_ANY";
  InputAction3[InputAction3["IA_FORWARD"] = 4] = "IA_FORWARD";
  InputAction3[InputAction3["IA_BACKWARD"] = 5] = "IA_BACKWARD";
  InputAction3[InputAction3["IA_RIGHT"] = 6] = "IA_RIGHT";
  InputAction3[InputAction3["IA_LEFT"] = 7] = "IA_LEFT";
  InputAction3[InputAction3["IA_JUMP"] = 8] = "IA_JUMP";
  InputAction3[InputAction3["IA_WALK"] = 9] = "IA_WALK";
  InputAction3[InputAction3["IA_ACTION_3"] = 10] = "IA_ACTION_3";
  InputAction3[InputAction3["IA_ACTION_4"] = 11] = "IA_ACTION_4";
  InputAction3[InputAction3["IA_ACTION_5"] = 12] = "IA_ACTION_5";
  InputAction3[InputAction3["IA_ACTION_6"] = 13] = "IA_ACTION_6";
  InputAction3[InputAction3["IA_MODIFIER"] = 14] = "IA_MODIFIER";
})(InputAction || (InputAction = {}));
var PointerEventType;
(function(PointerEventType2) {
  PointerEventType2[PointerEventType2["PET_UP"] = 0] = "PET_UP";
  PointerEventType2[PointerEventType2["PET_DOWN"] = 1] = "PET_DOWN";
  PointerEventType2[PointerEventType2["PET_HOVER_ENTER"] = 2] = "PET_HOVER_ENTER";
  PointerEventType2[PointerEventType2["PET_HOVER_LEAVE"] = 3] = "PET_HOVER_LEAVE";
  PointerEventType2[PointerEventType2["PET_PROXIMITY_ENTER"] = 4] = "PET_PROXIMITY_ENTER";
  PointerEventType2[PointerEventType2["PET_PROXIMITY_LEAVE"] = 5] = "PET_PROXIMITY_LEAVE";
  PointerEventType2[PointerEventType2["PET_DRAG_LOCKED"] = 6] = "PET_DRAG_LOCKED";
  PointerEventType2[PointerEventType2["PET_DRAG"] = 7] = "PET_DRAG";
  PointerEventType2[PointerEventType2["PET_DRAG_END"] = 8] = "PET_DRAG_END";
})(PointerEventType || (PointerEventType = {}));
var InteractionType;
(function(InteractionType2) {
  InteractionType2[InteractionType2["CURSOR"] = 0] = "CURSOR";
  InteractionType2[InteractionType2["PROXIMITY"] = 1] = "PROXIMITY";
})(InteractionType || (InteractionType = {}));

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/common/loading_state.gen.js
var LoadingState2;
(function(LoadingState3) {
  LoadingState3[LoadingState3["UNKNOWN"] = 0] = "UNKNOWN";
  LoadingState3[LoadingState3["LOADING"] = 1] = "LOADING";
  LoadingState3[LoadingState3["NOT_FOUND"] = 2] = "NOT_FOUND";
  LoadingState3[LoadingState3["FINISHED_WITH_ERROR"] = 3] = "FINISHED_WITH_ERROR";
  LoadingState3[LoadingState3["FINISHED"] = 4] = "FINISHED";
})(LoadingState2 || (LoadingState2 = {}));

// node_modules/@dcl/ecs/dist/components/generated/pb/decentraland/sdk/components/common/texts.gen.js
var TextAlignMode;
(function(TextAlignMode2) {
  TextAlignMode2[TextAlignMode2["TAM_TOP_LEFT"] = 0] = "TAM_TOP_LEFT";
  TextAlignMode2[TextAlignMode2["TAM_TOP_CENTER"] = 1] = "TAM_TOP_CENTER";
  TextAlignMode2[TextAlignMode2["TAM_TOP_RIGHT"] = 2] = "TAM_TOP_RIGHT";
  TextAlignMode2[TextAlignMode2["TAM_MIDDLE_LEFT"] = 3] = "TAM_MIDDLE_LEFT";
  TextAlignMode2[TextAlignMode2["TAM_MIDDLE_CENTER"] = 4] = "TAM_MIDDLE_CENTER";
  TextAlignMode2[TextAlignMode2["TAM_MIDDLE_RIGHT"] = 5] = "TAM_MIDDLE_RIGHT";
  TextAlignMode2[TextAlignMode2["TAM_BOTTOM_LEFT"] = 6] = "TAM_BOTTOM_LEFT";
  TextAlignMode2[TextAlignMode2["TAM_BOTTOM_CENTER"] = 7] = "TAM_BOTTOM_CENTER";
  TextAlignMode2[TextAlignMode2["TAM_BOTTOM_RIGHT"] = 8] = "TAM_BOTTOM_RIGHT";
})(TextAlignMode || (TextAlignMode = {}));
var Font;
(function(Font2) {
  Font2[Font2["F_SANS_SERIF"] = 0] = "F_SANS_SERIF";
  Font2[Font2["F_SERIF"] = 1] = "F_SERIF";
  Font2[Font2["F_MONOSPACE"] = 2] = "F_MONOSPACE";
})(Font || (Font = {}));

// node_modules/@dcl/ecs/dist/composite/components.js
function getCompositeRootComponent(engine6) {
  const component = engine6.getComponentOrNull("composite::root");
  if (component) {
    return component;
  }
  return engine6.defineComponent("composite::root", {
    src: Schemas2.String,
    entities: Schemas2.Array(Schemas2.Map({
      src: Schemas2.Entity,
      dest: Schemas2.Entity
    }))
  });
}

// node_modules/@dcl/ecs/dist/composite/path.js
var currentWorkingDir = "/";
function normalizeStringPosix(path, allowAboveRoot = false) {
  let res2 = "";
  let lastSegmentLength = 0;
  let lastSlash = -1;
  let dots = 0;
  let code;
  for (let i = 0; i <= path.length; ++i) {
    if (i < path.length)
      code = path.charCodeAt(i);
    else if (code === 47)
      break;
    else
      code = 47;
    if (code === 47) {
      if (lastSlash === i - 1 || dots === 1) {
      } else if (lastSlash !== i - 1 && dots === 2) {
        if (res2.length < 2 || lastSegmentLength !== 2 || res2.charCodeAt(res2.length - 1) !== 46 || res2.charCodeAt(res2.length - 2) !== 46) {
          if (res2.length > 2) {
            const lastSlashIndex = res2.lastIndexOf("/");
            if (lastSlashIndex !== res2.length - 1) {
              if (lastSlashIndex === -1) {
                res2 = "";
                lastSegmentLength = 0;
              } else {
                res2 = res2.slice(0, lastSlashIndex);
                lastSegmentLength = res2.length - 1 - res2.lastIndexOf("/");
              }
              lastSlash = i;
              dots = 0;
              continue;
            }
          } else if (res2.length === 2 || res2.length === 1) {
            res2 = "";
            lastSegmentLength = 0;
            lastSlash = i;
            dots = 0;
            continue;
          }
        }
        if (allowAboveRoot) {
          if (res2.length > 0)
            res2 += "/..";
          else
            res2 = "..";
          lastSegmentLength = 2;
        }
      } else {
        if (res2.length > 0)
          res2 += "/" + path.slice(lastSlash + 1, i);
        else
          res2 = path.slice(lastSlash + 1, i);
        lastSegmentLength = i - lastSlash - 1;
      }
      lastSlash = i;
      dots = 0;
    } else if (code === 46 && dots !== -1) {
      ++dots;
    } else {
      dots = -1;
    }
  }
  return res2;
}
function resolve(...args) {
  let resolvedPath = "";
  let resolvedAbsolute = false;
  let cwd;
  for (let i = args.length - 1; i >= -1 && !resolvedAbsolute; i--) {
    let path;
    if (i >= 0)
      path = args[i];
    else {
      if (cwd === void 0)
        cwd = currentWorkingDir;
      path = cwd;
    }
    if (path.length === 0) {
      continue;
    }
    resolvedPath = path + "/" + resolvedPath;
    resolvedAbsolute = path.charCodeAt(0) === 47;
  }
  resolvedPath = normalizeStringPosix(resolvedPath, !resolvedAbsolute);
  if (resolvedAbsolute) {
    if (resolvedPath.length > 0)
      return "/" + resolvedPath;
    else
      return "/";
  } else if (resolvedPath.length > 0) {
    return resolvedPath;
  } else {
    return ".";
  }
}
function dirname(path) {
  if (path.length === 0)
    return ".";
  let code = path.charCodeAt(0);
  const hasRoot = code === 47;
  let end = -1;
  let matchedSlash = true;
  for (let i = path.length - 1; i >= 1; --i) {
    code = path.charCodeAt(i);
    if (code === 47) {
      if (!matchedSlash) {
        end = i;
        break;
      }
    } else {
      matchedSlash = false;
    }
  }
  if (end === -1)
    return hasRoot ? "/" : ".";
  if (hasRoot && end === 1)
    return "//";
  return path.slice(0, end);
}
function resolveComposite(path, cwd) {
  const absolutePath = path.startsWith(".") ? resolve(cwd, path) : resolve(path);
  return absolutePath.substring(1);
}

// node_modules/@dcl/ecs/dist/composite/instance.js
var EntityMappingMode;
(function(EntityMappingMode2) {
  EntityMappingMode2[EntityMappingMode2["EMM_NONE"] = 0] = "EMM_NONE";
  EntityMappingMode2[EntityMappingMode2["EMM_NEXT_AVAILABLE"] = 1] = "EMM_NEXT_AVAILABLE";
  EntityMappingMode2[EntityMappingMode2["EMM_DIRECT_MAPPING"] = 2] = "EMM_DIRECT_MAPPING";
})(EntityMappingMode || (EntityMappingMode = {}));
function getComponentValue(componentDefinition, component) {
  if (component.data?.$case === "json") {
    return component.data.json;
  } else {
    return componentDefinition.schema.deserialize(new ReadWriteByteBuffer(component.data?.binary));
  }
}
var coreComponentDefinitionByName = {
  ...componentDefinitionByName,
  "core::AvatarShape": AvatarShape2,
  "core::AvatarEquippedData": AvatarEquippedData2
};
function getComponentDefinition(engine6, component) {
  const existingComponentDefinition = engine6.getComponentOrNull(component.name);
  if (!existingComponentDefinition) {
    if (component.name.startsWith("core::")) {
      if (component.name in coreComponentDefinitionByName) {
        return coreComponentDefinitionByName[component.name](engine6);
      } else {
        throw new Error(`The core component ${component.name} was not found.`);
      }
    } else if (component.jsonSchema) {
      return engine6.defineComponentFromSchema(component.name, Schemas2.fromJson(component.jsonSchema));
    } else {
      throw new Error(`Composite references undefined component "${component.name}". Ensure provider.schemas was registered pre-seal via setCompositeProvider().`);
    }
  } else {
    return existingComponentDefinition;
  }
}
function getEntityMapping(engine6, compositeEntity, mappedEntities, { entityMapping }) {
  const existingEntity = mappedEntities.get(compositeEntity);
  if (existingEntity !== void 0) {
    return existingEntity;
  }
  if (entityMapping?.type === EntityMappingMode.EMM_DIRECT_MAPPING) {
    const entity = entityMapping.getCompositeEntity(compositeEntity);
    mappedEntities.set(compositeEntity, entity);
    return entity;
  }
  const newEntity = entityMapping?.type === EntityMappingMode.EMM_NEXT_AVAILABLE ? entityMapping.getNextAvailableEntity() : engine6.addEntity();
  if (newEntity === null) {
    throw new Error("There is no more entities to allocate");
  }
  mappedEntities.set(compositeEntity, newEntity);
  return newEntity;
}
function instanceComposite(engine6, compositeResource, compositeProvider, options) {
  const { rootEntity, alreadyRequestedSrc: optionalAlreadyRequestedSrc, entityMapping } = options;
  const alreadyRequestedSrc = optionalAlreadyRequestedSrc || /* @__PURE__ */ new Set();
  const compositeDirectoryPath = dirname(resolve(compositeResource.src));
  const TransformComponentNumber = componentNumberFromName("core::Transform");
  const CompositeRootComponent = getCompositeRootComponent(engine6);
  let hadNestedComposite = false;
  const mappedEntities = /* @__PURE__ */ new Map();
  const getCompositeEntity = (compositeEntity) => getEntityMapping(engine6, compositeEntity, mappedEntities, options);
  const compositeRootEntity = rootEntity ?? getCompositeEntity(0);
  if (rootEntity !== void 0) {
    mappedEntities.set(0, rootEntity);
  }
  if (CompositeRootComponent) {
    const childrenComposite = compositeResource.composite.components.find((item) => item.name === CompositeRootComponent.componentName);
    if (childrenComposite) {
      for (const [childCompositeEntity, compositeRawData] of childrenComposite.data) {
        const childComposite = getComponentValue(CompositeRootComponent, compositeRawData);
        const childCompositePath = resolveComposite(childComposite.src, compositeDirectoryPath);
        const childCompositeResource = compositeProvider.getCompositeOrNull(childCompositePath);
        const targetEntity = getCompositeEntity(childCompositeEntity);
        if (childCompositeResource) {
          if (alreadyRequestedSrc.has(childCompositeResource.src) || childCompositeResource.src === compositeResource.src) {
            throw new Error(`Composite ${compositeResource.src} has a recursive instanciation while try to instance ${childCompositeResource.src}. Previous instances: ${alreadyRequestedSrc.toString()}`);
          }
          hadNestedComposite = true;
          instanceComposite(engine6, childCompositeResource, compositeProvider, {
            rootEntity: targetEntity,
            alreadyRequestedSrc: new Set(alreadyRequestedSrc).add(childCompositeResource.src),
            entityMapping: entityMapping?.type === EntityMappingMode.EMM_NEXT_AVAILABLE ? entityMapping : void 0
          });
        } else {
          console.warn(`Composite "${compositeResource.src}" references missing nested composite "${childCompositePath}". Skipping; the spawned subtree will be incomplete.`);
        }
      }
    }
  }
  for (const component of compositeResource.composite.components) {
    if (CompositeRootComponent && component.name === CompositeRootComponent.componentName)
      continue;
    const componentDefinition = getComponentDefinition(engine6, component);
    for (const [entity, compositeComponentValue] of component.data) {
      const componentValueDeserialized = getComponentValue(componentDefinition, compositeComponentValue);
      const targetEntity = getCompositeEntity(entity);
      const componentValue = componentDefinition.create(targetEntity, componentValueDeserialized);
      if (componentDefinition.componentId === TransformComponentNumber) {
        const transform = componentValue;
        if (transform.parent) {
          transform.parent = getCompositeEntity(transform.parent);
        } else {
          transform.parent = getCompositeEntity(0);
        }
      } else {
        Schemas2.mutateNestedValues(componentDefinition.schema.jsonSchema, componentValue, (value, valueType) => {
          if (valueType.serializationType === "entity") {
            return { changed: true, value: getCompositeEntity(value) };
          } else {
            return { changed: false };
          }
        });
      }
    }
  }
  if (hadNestedComposite) {
    const composite = CompositeRootComponent.getMutableOrNull(compositeRootEntity) || CompositeRootComponent.create(compositeRootEntity);
    for (const [entitySource, targetEntity] of mappedEntities) {
      composite.entities.push({
        src: entitySource,
        dest: targetEntity
      });
    }
    composite.src = compositeResource.src;
  }
  return compositeRootEntity;
}

// node_modules/@dcl/ecs/dist/composite/proto/gen/composite.gen.js
var import_minimal79 = __toESM(require_minimal2());

// node_modules/@dcl/ecs/dist/composite/proto/gen/google/protobuf/struct.gen.js
var import_minimal78 = __toESM(require_minimal2());
var NullValue;
(function(NullValue2) {
  NullValue2[NullValue2["NULL_VALUE"] = 0] = "NULL_VALUE";
})(NullValue || (NullValue = {}));
function nullValueFromJSON(object) {
  switch (object) {
    case 0:
    case "NULL_VALUE":
      return 0;
    default:
      throw new tsProtoGlobalThis2.Error("Unrecognized enum value " + object + " for enum NullValue");
  }
}
function nullValueToJSON(object) {
  switch (object) {
    case 0:
      return "NULL_VALUE";
    default:
      throw new tsProtoGlobalThis2.Error("Unrecognized enum value " + object + " for enum NullValue");
  }
}
function createBaseStruct() {
  return { fields: /* @__PURE__ */ new Map() };
}
var Struct;
(function(Struct2) {
  function encode(message, writer = import_minimal78.default.Writer.create()) {
    message.fields.forEach((value, key2) => {
      if (value !== void 0) {
        Struct_FieldsEntry.encode({ key: key2, value }, writer.uint32(10).fork()).ldelim();
      }
    });
    return writer;
  }
  Struct2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal78.default.Reader ? input : import_minimal78.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseStruct();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          const entry1 = Struct_FieldsEntry.decode(reader, reader.uint32());
          if (entry1.value !== void 0) {
            message.fields.set(entry1.key, entry1.value);
          }
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  Struct2.decode = decode;
  function fromJSON(object) {
    return {
      fields: isObject(object.fields) ? Object.entries(object.fields).reduce((acc, [key2, value]) => {
        acc.set(key2, value);
        return acc;
      }, /* @__PURE__ */ new Map()) : /* @__PURE__ */ new Map()
    };
  }
  Struct2.fromJSON = fromJSON;
  function toJSON(message) {
    const obj = {};
    obj.fields = {};
    if (message.fields) {
      message.fields.forEach((v, k) => {
        obj.fields[k] = v;
      });
    }
    return obj;
  }
  Struct2.toJSON = toJSON;
  function wrap(object) {
    const struct = createBaseStruct();
    if (object !== void 0) {
      Object.keys(object).forEach((key2) => {
        struct.fields.set(key2, object[key2]);
      });
    }
    return struct;
  }
  Struct2.wrap = wrap;
  function unwrap(message) {
    const object = {};
    [...message.fields.keys()].forEach((key2) => {
      object[key2] = message.fields.get(key2);
    });
    return object;
  }
  Struct2.unwrap = unwrap;
})(Struct || (Struct = {}));
function createBaseStruct_FieldsEntry() {
  return { key: "", value: void 0 };
}
var Struct_FieldsEntry;
(function(Struct_FieldsEntry2) {
  function encode(message, writer = import_minimal78.default.Writer.create()) {
    if (message.key !== "") {
      writer.uint32(10).string(message.key);
    }
    if (message.value !== void 0) {
      Value.encode(Value.wrap(message.value), writer.uint32(18).fork()).ldelim();
    }
    return writer;
  }
  Struct_FieldsEntry2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal78.default.Reader ? input : import_minimal78.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseStruct_FieldsEntry();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.key = reader.string();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.value = Value.unwrap(Value.decode(reader, reader.uint32()));
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  Struct_FieldsEntry2.decode = decode;
  function fromJSON(object) {
    return { key: isSet(object.key) ? String(object.key) : "", value: isSet(object?.value) ? object.value : void 0 };
  }
  Struct_FieldsEntry2.fromJSON = fromJSON;
  function toJSON(message) {
    const obj = {};
    message.key !== void 0 && (obj.key = message.key);
    message.value !== void 0 && (obj.value = message.value);
    return obj;
  }
  Struct_FieldsEntry2.toJSON = toJSON;
})(Struct_FieldsEntry || (Struct_FieldsEntry = {}));
function createBaseValue() {
  return { kind: void 0 };
}
var Value;
(function(Value2) {
  function encode(message, writer = import_minimal78.default.Writer.create()) {
    switch (message.kind?.$case) {
      case "nullValue":
        writer.uint32(8).int32(message.kind.nullValue);
        break;
      case "numberValue":
        writer.uint32(17).double(message.kind.numberValue);
        break;
      case "stringValue":
        writer.uint32(26).string(message.kind.stringValue);
        break;
      case "boolValue":
        writer.uint32(32).bool(message.kind.boolValue);
        break;
      case "structValue":
        Struct.encode(Struct.wrap(message.kind.structValue), writer.uint32(42).fork()).ldelim();
        break;
      case "listValue":
        ListValue.encode(ListValue.wrap(message.kind.listValue), writer.uint32(50).fork()).ldelim();
        break;
    }
    return writer;
  }
  Value2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal78.default.Reader ? input : import_minimal78.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseValue();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.kind = { $case: "nullValue", nullValue: reader.int32() };
          continue;
        case 2:
          if (tag !== 17) {
            break;
          }
          message.kind = { $case: "numberValue", numberValue: reader.double() };
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          message.kind = { $case: "stringValue", stringValue: reader.string() };
          continue;
        case 4:
          if (tag !== 32) {
            break;
          }
          message.kind = { $case: "boolValue", boolValue: reader.bool() };
          continue;
        case 5:
          if (tag !== 42) {
            break;
          }
          message.kind = { $case: "structValue", structValue: Struct.unwrap(Struct.decode(reader, reader.uint32())) };
          continue;
        case 6:
          if (tag !== 50) {
            break;
          }
          message.kind = { $case: "listValue", listValue: ListValue.unwrap(ListValue.decode(reader, reader.uint32())) };
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  Value2.decode = decode;
  function fromJSON(object) {
    return {
      kind: isSet(object.nullValue) ? { $case: "nullValue", nullValue: nullValueFromJSON(object.nullValue) } : isSet(object.numberValue) ? { $case: "numberValue", numberValue: Number(object.numberValue) } : isSet(object.stringValue) ? { $case: "stringValue", stringValue: String(object.stringValue) } : isSet(object.boolValue) ? { $case: "boolValue", boolValue: Boolean(object.boolValue) } : isSet(object.structValue) ? { $case: "structValue", structValue: object.structValue } : isSet(object.listValue) ? { $case: "listValue", listValue: [...object.listValue] } : void 0
    };
  }
  Value2.fromJSON = fromJSON;
  function toJSON(message) {
    const obj = {};
    message.kind?.$case === "nullValue" && (obj.nullValue = message.kind?.nullValue !== void 0 ? nullValueToJSON(message.kind?.nullValue) : void 0);
    message.kind?.$case === "numberValue" && (obj.numberValue = message.kind?.numberValue);
    message.kind?.$case === "stringValue" && (obj.stringValue = message.kind?.stringValue);
    message.kind?.$case === "boolValue" && (obj.boolValue = message.kind?.boolValue);
    message.kind?.$case === "structValue" && (obj.structValue = message.kind?.structValue);
    message.kind?.$case === "listValue" && (obj.listValue = message.kind?.listValue);
    return obj;
  }
  Value2.toJSON = toJSON;
  function wrap(value) {
    const result = createBaseValue();
    if (value === null) {
      result.kind = {
        $case: "nullValue",
        nullValue: 0
        /* NullValue.NULL_VALUE */
      };
    } else if (typeof value === "boolean") {
      result.kind = { $case: "boolValue", boolValue: value };
    } else if (typeof value === "number") {
      result.kind = { $case: "numberValue", numberValue: value };
    } else if (typeof value === "string") {
      result.kind = { $case: "stringValue", stringValue: value };
    } else if (Array.isArray(value)) {
      result.kind = { $case: "listValue", listValue: value };
    } else if (typeof value === "object") {
      result.kind = { $case: "structValue", structValue: value };
    } else if (typeof value !== "undefined") {
      throw new Error("Unsupported any value type: " + typeof value);
    }
    return result;
  }
  Value2.wrap = wrap;
  function unwrap(message) {
    if (message.kind?.$case === "nullValue") {
      return null;
    } else if (message.kind?.$case === "numberValue") {
      return message.kind?.numberValue;
    } else if (message.kind?.$case === "stringValue") {
      return message.kind?.stringValue;
    } else if (message.kind?.$case === "boolValue") {
      return message.kind?.boolValue;
    } else if (message.kind?.$case === "structValue") {
      return message.kind?.structValue;
    } else if (message.kind?.$case === "listValue") {
      return message.kind?.listValue;
    } else {
      return void 0;
    }
  }
  Value2.unwrap = unwrap;
})(Value || (Value = {}));
function createBaseListValue() {
  return { values: [] };
}
var ListValue;
(function(ListValue2) {
  function encode(message, writer = import_minimal78.default.Writer.create()) {
    for (const v of message.values) {
      Value.encode(Value.wrap(v), writer.uint32(10).fork()).ldelim();
    }
    return writer;
  }
  ListValue2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal78.default.Reader ? input : import_minimal78.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseListValue();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.values.push(Value.unwrap(Value.decode(reader, reader.uint32())));
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  ListValue2.decode = decode;
  function fromJSON(object) {
    return { values: Array.isArray(object?.values) ? [...object.values] : [] };
  }
  ListValue2.fromJSON = fromJSON;
  function toJSON(message) {
    const obj = {};
    if (message.values) {
      obj.values = message.values.map((e) => e);
    } else {
      obj.values = [];
    }
    return obj;
  }
  ListValue2.toJSON = toJSON;
  function wrap(array) {
    const result = createBaseListValue();
    result.values = array ?? [];
    return result;
  }
  ListValue2.wrap = wrap;
  function unwrap(message) {
    if (message?.hasOwnProperty("values") && Array.isArray(message.values)) {
      return message.values;
    } else {
      return message;
    }
  }
  ListValue2.unwrap = unwrap;
})(ListValue || (ListValue = {}));
var tsProtoGlobalThis2 = (() => {
  if (typeof globalThis !== "undefined") {
    return globalThis;
  }
  if (typeof self !== "undefined") {
    return self;
  }
  if (typeof window !== "undefined") {
    return window;
  }
  if (typeof global !== "undefined") {
    return global;
  }
  throw "Unable to locate global object";
})();
function isObject(value) {
  return typeof value === "object" && value !== null;
}
function isSet(value) {
  return value !== null && value !== void 0;
}

// node_modules/@dcl/ecs/dist/composite/proto/gen/composite.gen.js
function createBaseComponentData() {
  return { data: void 0 };
}
var ComponentData;
(function(ComponentData2) {
  function encode(message, writer = import_minimal79.default.Writer.create()) {
    switch (message.data?.$case) {
      case "json":
        Value.encode(Value.wrap(message.data.json), writer.uint32(10).fork()).ldelim();
        break;
      case "binary":
        writer.uint32(18).bytes(message.data.binary);
        break;
    }
    return writer;
  }
  ComponentData2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal79.default.Reader ? input : import_minimal79.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseComponentData();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.data = { $case: "json", json: Value.unwrap(Value.decode(reader, reader.uint32())) };
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.data = { $case: "binary", binary: reader.bytes() };
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  ComponentData2.decode = decode;
  function fromJSON(object) {
    return {
      data: isSet2(object.json) ? { $case: "json", json: object.json } : isSet2(object.binary) ? { $case: "binary", binary: bytesFromBase64(object.binary) } : void 0
    };
  }
  ComponentData2.fromJSON = fromJSON;
  function toJSON(message) {
    const obj = {};
    message.data?.$case === "json" && (obj.json = message.data?.json);
    message.data?.$case === "binary" && (obj.binary = message.data?.binary !== void 0 ? base64FromBytes(message.data?.binary) : void 0);
    return obj;
  }
  ComponentData2.toJSON = toJSON;
})(ComponentData || (ComponentData = {}));
function createBaseCompositeComponent() {
  return { name: "", jsonSchema: void 0, data: /* @__PURE__ */ new Map() };
}
var CompositeComponent;
(function(CompositeComponent2) {
  function encode(message, writer = import_minimal79.default.Writer.create()) {
    if (message.name !== "") {
      writer.uint32(10).string(message.name);
    }
    if (message.jsonSchema !== void 0) {
      Value.encode(Value.wrap(message.jsonSchema), writer.uint32(18).fork()).ldelim();
    }
    message.data.forEach((value, key2) => {
      CompositeComponent_DataEntry.encode({ key: key2, value }, writer.uint32(26).fork()).ldelim();
    });
    return writer;
  }
  CompositeComponent2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal79.default.Reader ? input : import_minimal79.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseCompositeComponent();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 10) {
            break;
          }
          message.name = reader.string();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.jsonSchema = Value.unwrap(Value.decode(reader, reader.uint32()));
          continue;
        case 3:
          if (tag !== 26) {
            break;
          }
          const entry3 = CompositeComponent_DataEntry.decode(reader, reader.uint32());
          if (entry3.value !== void 0) {
            message.data.set(entry3.key, entry3.value);
          }
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  CompositeComponent2.decode = decode;
  function fromJSON(object) {
    return {
      name: isSet2(object.name) ? String(object.name) : "",
      jsonSchema: isSet2(object?.jsonSchema) ? object.jsonSchema : void 0,
      data: isObject2(object.data) ? Object.entries(object.data).reduce((acc, [key2, value]) => {
        acc.set(Number(key2), ComponentData.fromJSON(value));
        return acc;
      }, /* @__PURE__ */ new Map()) : /* @__PURE__ */ new Map()
    };
  }
  CompositeComponent2.fromJSON = fromJSON;
  function toJSON(message) {
    const obj = {};
    message.name !== void 0 && (obj.name = message.name);
    message.jsonSchema !== void 0 && (obj.jsonSchema = message.jsonSchema);
    obj.data = {};
    if (message.data) {
      message.data.forEach((v, k) => {
        obj.data[k] = ComponentData.toJSON(v);
      });
    }
    return obj;
  }
  CompositeComponent2.toJSON = toJSON;
})(CompositeComponent || (CompositeComponent = {}));
function createBaseCompositeComponent_DataEntry() {
  return { key: 0, value: void 0 };
}
var CompositeComponent_DataEntry;
(function(CompositeComponent_DataEntry2) {
  function encode(message, writer = import_minimal79.default.Writer.create()) {
    if (message.key !== 0) {
      writer.uint32(8).int32(message.key);
    }
    if (message.value !== void 0) {
      ComponentData.encode(message.value, writer.uint32(18).fork()).ldelim();
    }
    return writer;
  }
  CompositeComponent_DataEntry2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal79.default.Reader ? input : import_minimal79.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseCompositeComponent_DataEntry();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.key = reader.int32();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.value = ComponentData.decode(reader, reader.uint32());
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  CompositeComponent_DataEntry2.decode = decode;
  function fromJSON(object) {
    return {
      key: isSet2(object.key) ? Number(object.key) : 0,
      value: isSet2(object.value) ? ComponentData.fromJSON(object.value) : void 0
    };
  }
  CompositeComponent_DataEntry2.fromJSON = fromJSON;
  function toJSON(message) {
    const obj = {};
    message.key !== void 0 && (obj.key = Math.round(message.key));
    message.value !== void 0 && (obj.value = message.value ? ComponentData.toJSON(message.value) : void 0);
    return obj;
  }
  CompositeComponent_DataEntry2.toJSON = toJSON;
})(CompositeComponent_DataEntry || (CompositeComponent_DataEntry = {}));
function createBaseCompositeDefinition() {
  return { version: 0, components: [] };
}
var CompositeDefinition;
(function(CompositeDefinition2) {
  function encode(message, writer = import_minimal79.default.Writer.create()) {
    if (message.version !== 0) {
      writer.uint32(8).int32(message.version);
    }
    for (const v of message.components) {
      CompositeComponent.encode(v, writer.uint32(18).fork()).ldelim();
    }
    return writer;
  }
  CompositeDefinition2.encode = encode;
  function decode(input, length2) {
    const reader = input instanceof import_minimal79.default.Reader ? input : import_minimal79.default.Reader.create(input);
    let end = length2 === void 0 ? reader.len : reader.pos + length2;
    const message = createBaseCompositeDefinition();
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
        case 1:
          if (tag !== 8) {
            break;
          }
          message.version = reader.int32();
          continue;
        case 2:
          if (tag !== 18) {
            break;
          }
          message.components.push(CompositeComponent.decode(reader, reader.uint32()));
          continue;
      }
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
      reader.skipType(tag & 7);
    }
    return message;
  }
  CompositeDefinition2.decode = decode;
  function fromJSON(object) {
    return {
      version: isSet2(object.version) ? Number(object.version) : 0,
      components: Array.isArray(object?.components) ? object.components.map((e) => CompositeComponent.fromJSON(e)) : []
    };
  }
  CompositeDefinition2.fromJSON = fromJSON;
  function toJSON(message) {
    const obj = {};
    message.version !== void 0 && (obj.version = Math.round(message.version));
    if (message.components) {
      obj.components = message.components.map((e) => e ? CompositeComponent.toJSON(e) : void 0);
    } else {
      obj.components = [];
    }
    return obj;
  }
  CompositeDefinition2.toJSON = toJSON;
})(CompositeDefinition || (CompositeDefinition = {}));
var tsProtoGlobalThis3 = (() => {
  if (typeof globalThis !== "undefined") {
    return globalThis;
  }
  if (typeof self !== "undefined") {
    return self;
  }
  if (typeof window !== "undefined") {
    return window;
  }
  if (typeof global !== "undefined") {
    return global;
  }
  throw "Unable to locate global object";
})();
function bytesFromBase64(b64) {
  if (tsProtoGlobalThis3.Buffer) {
    return Uint8Array.from(tsProtoGlobalThis3.Buffer.from(b64, "base64"));
  } else {
    const bin = tsProtoGlobalThis3.atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; ++i) {
      arr[i] = bin.charCodeAt(i);
    }
    return arr;
  }
}
function base64FromBytes(arr) {
  if (tsProtoGlobalThis3.Buffer) {
    return tsProtoGlobalThis3.Buffer.from(arr).toString("base64");
  } else {
    const bin = [];
    arr.forEach((byte) => {
      bin.push(String.fromCharCode(byte));
    });
    return tsProtoGlobalThis3.btoa(bin.join(""));
  }
}
function isObject2(value) {
  return typeof value === "object" && value !== null;
}
function isSet2(value) {
  return value !== null && value !== void 0;
}

// node_modules/@dcl/ecs/dist/composite/index.js
var Composite;
(function(Composite2) {
  function fromJson(object) {
    return CompositeDefinition.fromJSON(object);
  }
  Composite2.fromJson = fromJson;
  function fromBinary(buffer2) {
    return CompositeDefinition.decode(buffer2);
  }
  Composite2.fromBinary = fromBinary;
  function toJson(composite) {
    return CompositeDefinition.toJSON(composite);
  }
  Composite2.toJson = toJson;
  function toBinary(composite) {
    return CompositeDefinition.encode(composite).finish();
  }
  Composite2.toBinary = toBinary;
  function instance(engine6, compositeData, compositeProvider, options = {}) {
    return instanceComposite(engine6, compositeData, compositeProvider, options);
  }
  Composite2.instance = instance;
  function resolveAndNormalizePath(src, cwd = "/") {
    return resolveComposite(src, cwd);
  }
  Composite2.resolveAndNormalizePath = resolveAndNormalizePath;
})(Composite || (Composite = {}));

// node_modules/@dcl/ecs/dist/index.js
var Name2 = Name(engine4);
var Tags2 = Tags(engine4);

// node_modules/@dcl/sdk/players/index.js
var import_Runtime = __toESM(require_dcl_stub_target());
var PARCEL_SIZE = 16;
var SCENE_PARCELS_TIMEOUT_SECONDS = 10;
function parseSceneParcels(metadataJson) {
  const scene = JSON.parse(metadataJson)?.scene;
  const base = typeof scene?.base === "string" ? scene.base.split(",").map(Number) : [];
  const parcels = Array.isArray(scene?.parcels) ? scene.parcels : [];
  if (base.length !== 2 || !base.every(Number.isInteger) || !parcels.length)
    return null;
  return {
    baseX: base[0],
    baseZ: base[1],
    parcels: new Set(parcels.map((parcel) => String(parcel).replace(/\s/g, "")))
  };
}
function isInsideParcels(scene, position) {
  const x = scene.baseX + Math.floor(position.x / PARCEL_SIZE);
  const z = scene.baseZ + Math.floor(position.z / PARCEL_SIZE);
  return scene.parcels.has(`${x},${z}`);
}
var sceneParcelsPromise;
function loadSceneParcels() {
  if (!sceneParcelsPromise) {
    sceneParcelsPromise = Promise.resolve().then(() => (0, import_Runtime.getSceneInformation)({})).then(({ metadataJson }) => parseSceneParcels(metadataJson));
  }
  return sceneParcelsPromise;
}
function definePlayerHelper(engine6) {
  const Transform5 = Transform3(engine6);
  const PlayerIdentityData2 = PlayerIdentityData(engine6);
  const AvatarEquippedData3 = AvatarEquippedData2(engine6);
  const AvatarBase2 = AvatarBase(engine6);
  const playerEntities = /* @__PURE__ */ new Map();
  const onEnterSceneCb = [];
  const onLeaveSceneCb = [];
  function getPlayer2(user) {
    function getEntity() {
      if (!user?.userId)
        return engine6.PlayerEntity;
      for (const [entity, data] of engine6.getEntitiesWith(PlayerIdentityData2)) {
        if (data.address === user.userId) {
          return entity;
        }
      }
      return void 0;
    }
    const userEntity = getEntity();
    if (!userEntity)
      return null;
    const playerData = PlayerIdentityData2.getOrNull(userEntity);
    const avatarData = AvatarBase2.getOrNull(userEntity);
    const wearablesData = AvatarEquippedData3.getOrNull(userEntity);
    if (!playerData && !avatarData && !wearablesData)
      return null;
    return {
      entity: userEntity,
      name: avatarData?.name ?? "",
      isGuest: !!playerData?.isGuest,
      userId: playerData?.address ?? "",
      avatar: avatarData ?? void 0,
      // Component reads come back deeply readonly, so these are copied rather than
      // aliased: the public Player type promises plain mutable arrays, and handing
      // out the component's own frozen array would throw on any caller that writes.
      wearables: [...wearablesData?.wearableUrns ?? []],
      emotes: [...wearablesData?.emoteUrns ?? []],
      forceRender: [...wearablesData?.forceRender ?? []],
      position: Transform5.getOrNull(userEntity)?.position
    };
  }
  let sceneParcels = void 0;
  let sceneParcelsWait = 0;
  loadSceneParcels().then((parcels) => {
    if (sceneParcels === void 0)
      sceneParcels = parcels;
  }).catch(() => {
    if (sceneParcels === void 0)
      sceneParcels = null;
  });
  let localPlayerInside = false;
  let localPlayerAddress = "";
  function updateLocalPlayer(parcels) {
    const identity = PlayerIdentityData2.getOrNull(engine6.PlayerEntity);
    const position = Transform5.getOrNull(engine6.PlayerEntity)?.position;
    const inside = !!identity && !!position && AvatarBase2.has(engine6.PlayerEntity) && isInsideParcels(parcels, position);
    if (inside === localPlayerInside)
      return;
    localPlayerInside = inside;
    if (inside) {
      localPlayerAddress = identity.address;
      onEnterSceneCb.forEach((cb) => cb(getPlayer2()));
    } else {
      onLeaveSceneCb.forEach((cb) => cb(localPlayerAddress));
    }
  }
  engine6.addSystem((dt) => {
    if (sceneParcels === void 0) {
      sceneParcelsWait += dt;
      if (sceneParcelsWait >= SCENE_PARCELS_TIMEOUT_SECONDS) {
        sceneParcels = null;
        console.log("[players] getSceneInformation did not answer, tracking the local player by its components");
      }
    } else if (sceneParcels) {
      updateLocalPlayer(sceneParcels);
    }
    for (const [entity, identity] of engine6.getEntitiesWith(PlayerIdentityData2, AvatarBase2)) {
      if (entity === engine6.PlayerEntity && sceneParcels !== null)
        continue;
      if (!playerEntities.has(entity)) {
        playerEntities.set(entity, identity.address);
        if (onEnterSceneCb.length) {
          onEnterSceneCb.forEach((cb) => cb(getPlayer2({ userId: identity.address })));
        }
        AvatarBase2.onChange(entity, (value) => {
          if (!value && playerEntities.get(entity)) {
            onLeaveSceneCb.forEach((cb) => cb(playerEntities.get(entity)));
            playerEntities.delete(entity);
          }
        });
      }
    }
  });
  return {
    onEnterScene(cb) {
      onEnterSceneCb.push(cb);
    },
    onLeaveScene(cb) {
      onLeaveSceneCb.push(cb);
    },
    /**
     * Returns the info of the player if it's in the scene.
     */
    getPlayer: getPlayer2
  };
}
var players = definePlayerHelper(engine4);
var { getPlayer, onEnterScene, onLeaveScene } = players;

// src/level/daily.ts
var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function getDailyDate(now = /* @__PURE__ */ new Date()) {
  const ov = (CONFIG.daily.overrideDate || "").trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ov);
  let y, mo, d;
  if (m) {
    y = +m[1];
    mo = +m[2];
    d = +m[3];
  } else {
    y = now.getUTCFullYear();
    mo = now.getUTCMonth() + 1;
    d = now.getUTCDate();
  }
  const pad = (n) => (n < 10 ? "0" : "") + n;
  return { key: y + "-" + pad(mo) + "-" + pad(d), ymd: y * 1e4 + mo * 100 + d, label: MONTHS[mo - 1] + " " + d };
}
function dailySeedFor(ymd) {
  let h = ymd >>> 0;
  h = Math.imul(h ^ h >>> 16, 2246822507) >>> 0;
  h = Math.imul(h ^ h >>> 13, 3266489909) >>> 0;
  h = (h ^ h >>> 16) >>> 0;
  return h % 999999 + 1;
}
var currentDate = getDailyDate();
var MOVE_KEYS = [import_ecs5.InputAction.IA_FORWARD, import_ecs5.InputAction.IA_BACKWARD, import_ecs5.InputAction.IA_LEFT, import_ecs5.InputAction.IA_RIGHT];

// tilework/lilypads_probe/probe.ts
var PAD_RADIUS2 = 0.41;
var start = dailySeedFor(20261217);
var job = startGenJob(start);
var res = job.step(1e9);
while (!res && !job.dead) res = job.step(1e9);
var seed = res.winning ?? res.startSeed;
var tiles = addShiftedLayer(res.tiles, seed).tiles;
var w = layerWaterLevel(tiles);
setWaterLevel(w.y);
setLilypadLevel(tiles, seed);
var t0 = Date.now();
var pads = planLilypads(seed).flatMap((c) => c.pads);
var ms = Date.now() - t0;
var ds = pads.map((p) => 2 * PAD_RADIUS2 * p.s).sort((a, b) => a - b);
var q = (f) => ds[Math.min(ds.length - 1, Math.floor(f * ds.length))].toFixed(2);
var area = pads.reduce((a, p) => a + Math.PI * (PAD_RADIUS2 * p.s) ** 2, 0);
console.log("daily start", start, "winning", seed, "tiles", tiles.length, "water y", w.y.toFixed(2));
console.log("pads", pads.length, "diam min", ds[0].toFixed(2), "p25", q(0.25), "median", q(0.5), "p75", q(0.75), "max", ds[ds.length - 1].toFixed(2), "mean", (ds.reduce((a, b) => a + b, 0) / ds.length).toFixed(2), "pad area m2", area.toFixed(0), "plan ms", ms);
/*! Bundled license information:

long/umd/index.js:
long/index.js:
  (**
   * @license
   * Copyright 2009 The Closure Library Authors
   * Copyright 2020 Daniel Wirtz / The long.js Authors.
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *     http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *
   * SPDX-License-Identifier: Apache-2.0
   *)
*/
