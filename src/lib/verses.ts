import { TZ } from './services/time';

/**
 * Encouraging Bible verses for the footer, one per day.
 * Both translations are in the public domain: Reina-Valera 1909 (with "á" written as today's "a") and the
 * New Heart English Bible. Long verses are shortened to one part, without changing the words that remain.
 * [Spanish reference, Spanish text, English reference, English text]
 */
export const VERSES: readonly (readonly [string, string, string, string])[] = [
  ['Salmos 118:24', 'Este es el día que hizo Jehová: nos gozaremos y alegraremos en él.', 'Psalm 118:24', 'This is the day that the Lord has made. We will rejoice and be glad in it!'],
  ['Mateo 11:28', 'Venid a mí todos los que estáis trabajados y cargados, que yo os haré descansar.', 'Matthew 11:28', 'Come to me, all you who labor and are heavily burdened, and I will give you rest.'],
  ['Lamentaciones 3:23', 'Nuevas son cada mañana; grande es tu fidelidad.', 'Lamentations 3:23', 'They are new every morning; great is your faithfulness.'],
  ['Filipenses 4:13', 'Todo lo puedo en Cristo que me fortalece.', 'Philippians 4:13', 'I can do all things through him who strengthens me.'],
  ['Salmos 34:18', 'Cercano está Jehová a los quebrantados de corazón.', 'Psalm 34:18', 'The Lord is near to those who have a broken heart.'],
  ['Isaías 41:10', 'No temas, que yo soy contigo; no desmayes, que yo soy tu Dios.', 'Isaiah 41:10', 'Do not be afraid, for I am with you. Do not be dismayed, for I am your God.'],
  ['Salmos 126:5', 'Los que sembraron con lágrimas, con regocijo segarán.', 'Psalm 126:5', 'Those who sow in tears will reap in joy.'],
  ['Salmos 23:1', 'Jehová es mi pastor; nada me faltará.', 'Psalm 23:1', 'The Lord is my shepherd: I shall lack nothing.'],
  ['Romanos 8:31', 'Si Dios por nosotros, ¿quién contra nosotros?', 'Romans 8:31', 'If God is for us, who can be against us?'],
  ['Salmos 30:5', 'Por la tarde durará el lloro, y a la mañana vendrá la alegría.', 'Psalm 30:5', 'Weeping may stay for the night, but joy comes in the morning.'],
  ['Isaías 40:29', 'Él da esfuerzo al cansado, y multiplica las fuerzas al que no tiene ningunas.', 'Isaiah 40:29', 'He gives power to the weak. He increases the strength of him who has no might.'],
  ['Juan 14:27', 'La paz os dejo, mi paz os doy. No se turbe vuestro corazón, ni tenga miedo.', 'John 14:27', 'Peace I leave with you. My peace I give to you. Do not let your heart be troubled, neither let it be afraid.'],
  ['Salmos 46:1', 'Dios es nuestro amparo y fortaleza, nuestro pronto auxilio en las tribulaciones.', 'Psalm 46:1', 'God is our refuge and strength, a very present help in trouble.'],
  ['Filipenses 4:4', 'Gozaos en el Señor siempre: otra vez digo: Que os gocéis.', 'Philippians 4:4', 'Rejoice in the Lord always! Again I will say, Rejoice!'],
  ['Josué 1:9', 'No temas ni desmayes, porque Jehová tu Dios será contigo en donde quiera que fueres.', 'Joshua 1:9', 'Do not be afraid, neither be dismayed: for the Lord your God is with you wherever you go.'],
  ['Salmos 147:3', 'Él sana a los quebrantados de corazón, y liga sus heridas.', 'Psalm 147:3', 'He heals the broken in heart, and binds up their wounds.'],
  ['Números 6:24', 'Jehová te bendiga, y te guarde.', 'Numbers 6:24', 'The Lord bless you, and keep you.'],
  ['Gálatas 6:9', 'No nos cansemos, pues, de hacer bien; que a su tiempo segaremos, si no hubiéremos desmayado.', 'Galatians 6:9', 'Let us not be weary in doing good, for we will reap in due season, if we do not give up.'],
  ['Salmos 121:2', 'Mi socorro viene de Jehová, que hizo los cielos y la tierra.', 'Psalm 121:2', 'My help comes from the Lord, who made heaven and earth.'],
  ['Isaías 40:31', 'Los que esperan a Jehová tendrán nuevas fuerzas; levantarán las alas como águilas.', 'Isaiah 40:31', 'Those who wait for the Lord will renew their strength. They will mount up with wings like eagles.'],
  ['Mateo 28:20', 'Yo estoy con vosotros todos los días, hasta el fin del mundo.', 'Matthew 28:20', 'I am with you always, even to the end of the age.'],
  ['Salmos 94:19', 'En la multitud de mis pensamientos dentro de mí, tus consolaciones alegraban mi alma.', 'Psalm 94:19', 'In the multitude of my thoughts within me, your comforts delight my soul.'],
  ['Nehemías 8:10', 'El gozo de Jehová es vuestra fortaleza.', 'Nehemiah 8:10', 'The joy of the Lord is your strength.'],
  ['Salmos 56:3', 'En el día que temo, yo en ti confío.', 'Psalm 56:3', 'When I am afraid, I will put my trust in you.'],
  ['2 Corintios 12:9', 'Bástate mi gracia; porque mi potencia en la flaqueza se perfecciona.', '2 Corinthians 12:9', 'My grace is sufficient for you, for power is made perfect in weakness.'],
  ['Éxodo 33:14', 'Mi rostro irá contigo, y te haré descansar.', 'Exodus 33:14', 'My presence will go with you, and I will give you rest.'],
  ['Salmos 126:3', 'Grandes cosas ha hecho Jehová con nosotros; estaremos alegres.', 'Psalm 126:3', 'The Lord has done great things for us, and we are glad.'],
  ['Juan 16:33', 'En el mundo tendréis aflicción: mas confiad, yo he vencido al mundo.', 'John 16:33', 'In the world you have oppression; but cheer up! I have overcome the world.'],
  ['Hebreos 13:5', 'No te desampararé, ni te dejaré.', 'Hebrews 13:5', 'I will never leave you or forsake you.'],
  ['Salmos 145:18', 'Cercano está Jehová a todos los que le invocan.', 'Psalm 145:18', 'The Lord is near to all those who call on him.'],
  ['Sofonías 3:17', 'Jehová en medio de ti, poderoso, él salvará; gozaráse sobre ti con alegría.', 'Zephaniah 3:17', 'He will rejoice over you with joy. He will calm you in his love.'],
];

/** Changes at midnight in Chile and goes through the whole list before repeating. */
export function verseOfTheDay(now = new Date()) {
  const day = Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now)) / 864e5;
  return VERSES[day % VERSES.length];
}
