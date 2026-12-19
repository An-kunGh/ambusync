/* Profil Operator: data akun dan ubah password. Logikanya dipakai bersama di /shared/js/profil.js. */
import { pasangLayout } from '/shared/js/layout.js';
import { pasangProfil } from '/shared/js/profil.js';

pasangLayout().then(pasangProfil).catch(err => console.error(err));
