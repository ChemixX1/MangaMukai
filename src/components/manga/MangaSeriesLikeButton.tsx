import { Heart, Loader2 } from 'lucide-react';

type MangaSeriesLikeButtonProps = {
  liked: boolean;
  likes: number;
  busy: boolean;
  disabled: boolean;
  onClick: () => void;
};

export const MangaSeriesLikeButton = ({ liked, likes, busy, disabled, onClick }: MangaSeriesLikeButtonProps) => (
  <button type="button" className="manga-series-reaction" aria-label={liked ? 'Quitar Me gusta de la serie' : 'Me gusta esta serie'} aria-pressed={liked} disabled={disabled} onClick={onClick}>
    {busy ? <Loader2 className="animate-spin" size={24} /> : <Heart size={24} fill={liked ? 'currentColor' : 'none'} />}
    <span className="tabular-nums">{likes}</span>
  </button>
);
