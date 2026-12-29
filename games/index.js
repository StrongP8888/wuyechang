// 片單：午夜場的九部片。要加新片，就在 games/ 加一個檔，然後列在這裡。
import hush from './hush.js';
import songsha from './songsha.js';
import tag from './tag.js';
import metro from './metro.js';
import mall from './mall.js';
import vigil from './vigil.js';
import mine from './mine.js';
import camp from './camp.js';
import mole from './mole.js';
import { SHOWS } from './shows.js';
export const GAMES = [hush, songsha, tag, metro, mall, vigil, mine, camp, mole];
for (const g of GAMES) g.showcase ||= SHOWS[g.id]; // 大廳選到這一部時，背後演的那一小段 3D 近景
