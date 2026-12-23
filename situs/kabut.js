// Pergantian antar parfum: semburan kabut keluar dari tutup botol, melebar sampai memenuhi layar, dan dunia berikutnya muncul
// di dalamnya. Yang digambar hanya dunia yang datang beserta kabutnya, tembus pandang; dunia yang ditinggalkan tetap di halaman.
export const BUSUR = 90; // sejauh ini kedua botol berputar selama kabutnya lewat, dalam derajat
const AMP = 0.2, TEPI = 0.075; // seberapa bergumpal muka kabutnya, dan selembut apa dunia baru muncul di belakangnya
const LUAR = AMP * 0.75 + TEPI + 0.1; // muka kabut mulai sejauh ini sebelum pusatnya, dan berakhir sejauh ini setelah sudut layar

const KABUT = (botol) => `#version 300 es
${botol}
uniform sampler2D foto, derau;
uniform vec2 layar, pusat; // piksel; titik semprot, 0..1 dari kiri atas
uniform vec4 potong, bidang; // bagian foto yang terlihat dan kotak botol di layar: x, y, lebar, tinggi (0..1)
uniform vec4 pudar; // lebar tepi kotak yang memudar: kiri, kanan, atas, bawah (0..1 dari kotak; 0 = menempel di pinggir foto)
uniform float maju, waktu, rinci, adaBotol; // rinci: tingkat mipmap foto yang setajam layar
in vec2 uv;
out vec4 warna;

vec3 dunia(float kabur, vec2 geser) {
  vec3 c = textureLod(foto, potong.xy + (uv + geser) * potong.zw, rinci + kabur).rgb;
  vec2 k = (uv - bidang.xy) / bidang.zw;
  if (adaBotol > 0.0 && k.x > 0.0 && k.y > 0.0 && k.x < 1.0 && k.y < 1.0) {
    vec4 t = vec4(k.x, 1.0 - k.x, k.y, 1.0 - k.y), l = mix(clamp(t / max(pudar, 1e-5), 0.0, 1.0), vec4(1.0), step(pudar, vec4(0.0)));
    c = mix(c, putaran(k), l.x * l.y * l.z * l.w);
  }
  return c;
}
void main() {
  vec2 p = (uv - pusat) * vec2(layar.x / layar.y, 1.0), jauh = max(pusat, 1.0 - pusat) * vec2(layar.x / layar.y, 1.0);
  float r = length(p) / length(jauh), muka = mix(-${LUAR.toFixed(3)}, 1.0 + ${LUAR.toFixed(3)}, maju);
  // Sesudah baris ini tidak boleh ada texture() biasa: di tepinya tingkat mipmapnya tidak terdefinisi.
  if (r - ${(AMP * 0.8 + 0.34).toFixed(3)} > muka) { warna = vec4(0.0); return; } // kabutnya belum sampai
  // Gumpalannya ikut membesar bersama semburannya, bukan pola diam yang tersingkap.
  vec2 s = p / (0.75 + 1.5 * maju) + vec2(0.0, waktu * 0.012);
  vec2 aduk = textureLod(derau, s * 0.55 + vec2(waktu * 0.008, 0.0), 0.0).rg - 0.5;
  vec2 g = s * 0.8 + aduk * 0.42;
  float besar = textureLod(derau, g, 0.0).r, sedang = textureLod(derau, g * 2.3 + aduk * 0.3, 0.0).g, halus = textureLod(derau, g * 6.1 - waktu * 0.02, 0.0).r;
  float n = besar * 0.62 + sedang * 0.28 + halus * 0.10;
  float e = r + ${AMP.toFixed(3)} * (n - 0.5) * 2.6 - muka; // di bawah 0: sudah dilewati muka kabut
  float ada = smoothstep(${TEPI.toFixed(3)}, -${TEPI.toFixed(3)}, e);
  // Tebal di mukanya, menipis cepat ke depan dan pelan ke belakang.
  float tebal = e > 0.0 ? exp(-e * e / 0.012) : exp(-e * e / 0.045);
  tebal *= smoothstep(0.0, 0.1, maju) * (1.0 - smoothstep(0.88, 1.0, maju)) * mix(0.72, 1.0, smoothstep(0.3, 0.62, sedang * 0.6 + halus * 0.4));
  vec3 c = ada > 0.0 ? dunia(4.5 * smoothstep(-0.32, 0.0, e), aduk * 0.05 * smoothstep(-0.3, 0.05, e)) : vec3(0.0);
  // Kabutnya disinari dunia yang datang, dari kiri atas.
  vec3 cahaya = textureLod(foto, potong.xy + uv * potong.zw, rinci + 7.0).rgb;
  float sisi = n - (textureLod(derau, g + vec2(0.035, 0.045), 0.0).r * 0.62 + sedang * 0.28 + halus * 0.10);
  // Selalu terang: di dunia yang gelap, kabut sewarna dunianya terlihat seperti asap.
  float puncak = max(cahaya.r, max(cahaya.g, cahaya.b));
  vec3 kabut = mix(vec3(1.0), cahaya / max(puncak, 0.02), 0.3) * (0.7 + 0.22 * puncak) * (1.0 + sisi * 1.8);
  float a = clamp(tebal * 0.96, 0.0, 1.0);
  float bintik = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5; // tanpa ini gradasinya bergaris
  warna = vec4(kabut * a + c * ada * (1.0 - a) + bintik / 255.0, a + ada * (1.0 - a));
  warna.rgb = clamp(warna.rgb, 0.0, warna.a);
}`;

// Derau yang bersambung di tepinya: lima lapis nilai acak yang dihaluskan, dua saluran.
function buatDerau(n = 256) {
  const isi = new Uint8Array(n * n * 4);
  let benih = 7;
  const acak = () => (benih = (benih * 16807) % 2147483647) / 2147483647;
  for (let saluran = 0; saluran < 2; saluran++) {
    const jumlah = new Float32Array(n * n);
    for (let sel = 4, kuat = 0.5; sel <= 64; sel *= 2, kuat *= 0.5) {
      const titik = Float32Array.from({ length: sel * sel }, acak), langkah = n / sel;
      for (let y = 0; y < n; y++) {
        const v = y / langkah, y0 = v | 0, fy = v - y0, ty = fy * fy * (3 - 2 * fy), a = y0 * sel, b = ((y0 + 1) % sel) * sel;
        for (let x = 0; x < n; x++) {
          const u = x / langkah, x0 = u | 0, fx = u - x0, tx = fx * fx * (3 - 2 * fx), x1 = (x0 + 1) % sel;
          const atas = titik[a + x0] + (titik[a + x1] - titik[a + x0]) * tx, bawah = titik[b + x0] + (titik[b + x1] - titik[b + x0]) * tx;
          jumlah[y * n + x] += (atas + (bawah - atas) * ty) * kuat;
        }
      }
    }
    for (let i = 0; i < n * n; i++) isi[i * 4 + saluran] = Math.round(Math.min(Math.max((jumlah[i] / 0.96875 - 0.5) * 1.5 + 0.5, 0), 1) * 255);
  }
  return isi;
}

// Kapan muka kabut melewati sebuah titik (0..1), untuk mengganti tulisan bersamanya. Titik dan pusat dalam 0..1, rasio = lebar / tinggi.
export function saatTiba([x, y], [px, py], rasio) {
  const r = Math.hypot((x - px) * rasio, y - py) / Math.hypot(Math.max(px, 1 - px) * rasio, Math.max(py, 1 - py));
  return (r + LUAR) / (1 + 2 * LUAR);
}

export function buatKabut(gl, titik, botol, pasang) {
  const program = gl.createProgram();
  for (const [jenis, isi] of [[gl.VERTEX_SHADER, titik], [gl.FRAGMENT_SHADER, KABUT(botol)]]) {
    const s = gl.createShader(jenis);
    gl.shaderSource(s, isi); gl.compileShader(s); gl.attachShader(program, s);
  }
  gl.linkProgram(program);
  const sejajar = gl.getExtension('KHR_parallel_shader_compile');
  let u = null, derau = null, gagal = false;
  return {
    // Menyusun shader makan puluhan milidetik: ditunggu di latar belakang, supaya tidak menyendat putaran pembuka.
    // null: gagal, jangan ditunggu lagi.
    siap() {
      if (u || gagal) return u ? true : null;
      if (sejajar && !gl.getProgramParameter(program, sejajar.COMPLETION_STATUS_KHR)) return false;
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gagal = true; console.warn('Kabut tidak bisa disusun:', gl.getProgramInfoLog(program)); return null; }
      gl.useProgram(program);
      u = Object.fromEntries(['a', 'b', 'alir', 'z', 'campur', 'skala', 'kotak', 'petak', 'langkah', 'foto', 'derau', 'layar', 'pusat', 'potong', 'bidang', 'pudar', 'maju', 'waktu', 'rinci', 'adaBotol'].map((n) => [n, gl.getUniformLocation(program, n)]));
      ['a', 'b', 'alir', null, 'foto', 'derau'].forEach((n, i) => n && gl.uniform1i(u[n], i));
      derau = gl.createTexture();
      pasang(3, derau);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, buatDerau());
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      return true;
    },
    pakai() { gl.useProgram(program); return u; },
    lukis(foto, { layar, pusat, potong, bidang, pudar, maju, waktu, rinci, adaBotol }) {
      pasang(4, foto); pasang(5, derau);
      gl.uniform2f(u.layar, ...layar); gl.uniform2f(u.pusat, ...pusat);
      gl.uniform4f(u.potong, ...potong); gl.uniform4f(u.bidang, ...bidang); gl.uniform4f(u.pudar, ...pudar);
      gl.uniform1f(u.maju, maju); gl.uniform1f(u.waktu, waktu); gl.uniform1f(u.rinci, rinci); gl.uniform1f(u.adaBotol, adaBotol ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
