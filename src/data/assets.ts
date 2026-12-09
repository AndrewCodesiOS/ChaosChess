import emblemKing from '../assets/images/pwa_emblem_king_1796783010069.jpg';
import cardTempoSurge from '../assets/images/card_tempo_surge_1796783008951.jpg';
import cardStasisSnare from '../assets/images/card_stasis_snare_1796783010365.jpg';
import cardAegisWard from '../assets/images/card_aegis_ward_1796783011911.jpg';
import cardPhantomWarp from '../assets/images/card_phantom_warp_1796783011261.jpg';
import cardPawnAscension from '../assets/images/card_pawn_ascension_1796783013224.jpg';

export const ART_ASSETS = {
  emblemKing,
  cards: {
    tempo_surge: cardTempoSurge,
    stasis_snare: cardStasisSnare,
    aegis_ward: cardAegisWard,
    phantom_warp: cardPhantomWarp,
    pawn_ascension: cardPawnAscension,
  },
} as const;
