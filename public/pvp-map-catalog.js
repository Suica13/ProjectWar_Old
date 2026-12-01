import {NATIVE_PVP_MAPS} from './native-pvp-maps.js';
import {prepareHeadquarters} from './headquarters.js';
import {NEWCITY_MAP} from './newcity-map.js';
import {NEW_PVP_MAPS} from './pvp-maps.js';
export const PVP_MAPS=[NEWCITY_MAP,...NATIVE_PVP_MAPS,...NEW_PVP_MAPS].map(prepareHeadquarters);
export const pvpMapById=id=>PVP_MAPS.find(m=>m.id===id);
