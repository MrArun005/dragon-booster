/** Everybody with a line to say. `look` dresses both the rider on the bike and the portrait. */
export const CAST = {
  ari: { name: 'You', full: 'Ari', look: { number: 7, face: 'jet', cut: 0, shell: 0, jacket: 0xb8321f, trim: 0xffb000, pants: 0x23262e, helmet: 0xf4ead2, visor: 0x16181d, skin: '#b57a50', hair: '#1b1412', scarf: 0xffb000 } },
  bash: { name: 'Uncle Bash', look: { jacket: 0x5b6b4a, trim: 0xd9c9a0, pants: 0x3a3128, helmet: 0x6b5a3a, visor: 0x111111, skin: '#9a6440', hair: '#d9d5cc', beard: true, cap: '#5b6b4a' } },
  mina: { name: 'Mina', look: { jacket: 0x1c8f86, trim: 0xf4ead2, pants: 0x1d2430, helmet: 0x1c8f86, visor: 0x101418, skin: '#c98d62', hair: '#20120e', long: true, headset: true } },
  rosa: { name: 'Rosa Chains', look: { cut: 2, shell: 2, bulk: -0.012, jacket: 0x7a1240, trim: 0xe8e1d4, pants: 0x14141a, helmet: 0x7a1240, visor: 0x2a0a18, skin: '#d59c74', hair: '#a8322a', long: true } },
  tank: { name: 'Tank', look: { cut: 1, shell: 0, bulk: 0.034, face: 'beard', jacket: 0x3b4252, trim: 0xf2a516, pants: 0x20242c, helmet: 0x2b2f38, visor: 0x0b0c10, skin: '#7e4e32', hair: '#0f0c0b', beard: true } },
  ghost: { name: 'Ghost', look: { cut: 4, shell: 4, jacket: 0xe7e7ea, trim: 0x8a8f99, pants: 0xcfd2d8, helmet: 0xf7f7fa, visor: 0x05070a, skin: '#b57a50', hair: '#1b1412', mask: true, scarf: 0xf7f7fa } },
  courier: { name: 'Snitch', look: { cut: 3, shell: 1, bulk: -0.008, face: 'jet', jacket: 0x9aa33a, trim: 0x1a1a1a, pants: 0x2b2b24, helmet: 0x9aa33a, visor: 0x14160a, skin: '#c4906a', hair: '#5a3a20' } },
  vex: { name: 'Vex', look: { cut: 2, shell: 3, bulk: 0.01, jacket: 0x0d0d11, trim: 0xff2e2e, pants: 0x0d0d11, helmet: 0x0d0d11, visor: 0xff2e2e, skin: '#c9a184', hair: '#0a0a0c', scar: true } },
  dev: { name: 'Dev', look: { cut: 4, shell: 4, jacket: 0xe7e7ea, trim: 0x8a8f99, pants: 0xcfd2d8, helmet: 0xf7f7fa, visor: 0x05070a, skin: '#b57a50', hair: '#1b1412', scarf: 0xffb000 } },
  empress: { name: 'Empress', look: { face: 'slim', cut: 2, shell: 3, bulk: -0.01, jacket: 0x0c5a48, trim: 0xf0c24a, pants: 0x10201c, helmet: 0xf0c24a, visor: 0x06201a, skin: '#b9835c', hair: '#e8e4dc', long: true } },
  cop: { name: 'Officer Rao', look: { cut: 2, shell: 1, bulk: 0.012, face: 'open', jacket: 0x23407a, trim: 0xf4f4f4, pants: 0x1a2438, helmet: 0xf4f4f4, visor: 0x101820, skin: '#a86f48', hair: '#17110f', cap: '#23407a' } },
};
/** The rest of the field: names on the board, no lines. */
export const FIELD = [
  ['Biscuit', 0xc77f2a, 0xf4ead2], ['Natty', 0x2f6fb0, 0xffffff], ['Gears', 0x5a5f68, 0xff7a1a], ['Lolly', 0xe05a8a, 0xfff0a0], ['Slim', 0x3a7a3a, 0xe8e8e8], ['Moth', 0x6a4a8a, 0xd0c0ff], ['Dukes', 0x8a2a20, 0xffd060],
  ['Pepper', 0xb0281a, 0x111111], ['Tin Man', 0xa8b0b8, 0x30343a], ['Jolt', 0xe8c020, 0x1a1a1a], ['Kabir', 0x1a6a6a, 0xffa040],
].map(([name, jacket, trim], i) => ({ name, look: { cut: [0, 3, 1, 2, 4][i % 5], shell: [1, 0, 3, 2][i % 4], bulk: [0.02, -0.008, 0.006, -0.01, -0.014, 0, 0.026, 0.01, 0.014, -0.004, 0.004][i], face: ['open', 'jet', 'full', 'slim', 'full', 'full', 'beard', 'full', 'open', 'full', 'beard'][i], long: i === 3 || i === 5, skin: ['#b57a50', '#8a5636', '#c98d62', '#d59c74'][i % 4], hair: ['#1b1412', '#3a2418', '#0f0c0b'][i % 3], jacket, trim, pants: 0x22252c, helmet: jacket, visor: 0x0e1014 } }));
