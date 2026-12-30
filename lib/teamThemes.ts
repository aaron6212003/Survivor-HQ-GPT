import {INITIAL_TEAMS} from './nflData';

type Palette = {code:string; name:string; base:string; accent:string};
// Choose a dark team color for the surface and a contrasting trim for controls.
const hockey = [
 ['ANA','Anaheim Ducks','101820','FC4C02'],
 ['BOS','Boston Bruins','000000','FFB81C'],
 ['BUF','Buffalo Sabres','003087','FFB81C'],
 ['CGY','Calgary Flames','C8102E','F1BE48'],
 ['CAR','Carolina Hurricanes','101820','CC0000'],
 ['CHI','Chicago Blackhawks','000000','CF0A2C'],
 ['COL','Colorado Avalanche','6F263D','236192'],
 ['CBJ','Columbus Blue Jackets','002654','CE1126'],
 ['DAL','Dallas Stars','006847','8F8F8C'],
 ['DET','Detroit Red Wings','CE1126','FFFFFF'],
 ['EDM','Edmonton Oilers','003087','FF4C00'],
 ['FLA','Florida Panthers','041E42','C8102E'],
 ['LAK','Los Angeles Kings','111111','A2AAAD'],
 ['MIN','Minnesota Wild','154734','A6192E'],
 ['MTL','Montréal Canadiens','192168','AF1E2D'],
 ['NSH','Nashville Predators','041E42','FFB81C'],
 ['NJD','New Jersey Devils','000000','CE1126'],
 ['NYI','New York Islanders','00539B','F47D30'],
 ['NYR','New York Rangers','0038A8','CE1126'],
 ['OTT','Ottawa Senators','000000','C52032'],
 ['PHI','Philadelphia Flyers','000000','F74902'],
 ['PIT','Pittsburgh Penguins','000000','FCB514'],
 ['SJS','San Jose Sharks','006D75','EA7200'],
 ['SEA','Seattle Kraken','001628','99D9D9'],
 ['STL','St. Louis Blues','002F87','FCB514'],
 ['TBL','Tampa Bay Lightning','002868','FFFFFF'],
 ['TOR','Toronto Maple Leafs','00205B','FFFFFF'],
 ['UTA','Utah Mammoth','010101','6CACE4'],
 ['VAN','Vancouver Canucks','00205B','00843D'],
 ['VGK','Vegas Golden Knights','333F42','B4975A'],
 ['WSH','Washington Capitals','041E42','C8102E'],
 ['WPG','Winnipeg Jets','041E42','7B303E']
];
export const palettes:Record<'NFL'|'NHL',Palette[]>={
 NFL:INITIAL_TEAMS.map(({code,name,primary_color,secondary_color})=>{
   const reverse=['#101820','#000000','#002244','#041E42'].includes(secondary_color);
   return {code,name,base:reverse?secondary_color:primary_color,accent:reverse?primary_color:secondary_color};
 }).sort((a,b)=>a.name.localeCompare(b.name)),
 NHL:hockey.map(([code,name,base,accent])=>({code,name,base:'#'+base,accent:'#'+accent}))
};
