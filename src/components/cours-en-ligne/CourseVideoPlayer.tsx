import { useState } from 'react';

/** Reading only: play, seek or finish never writes pedagogical evidence. */
export default function CourseVideoPlayer({ url, nom, secureMode = false }: { url: string; nom: string; secureMode?: boolean }) {
  const [erreur, setErreur] = useState(false);
  return <div className="w-full min-w-0 space-y-2">
    <video key={url} src={url} controls playsInline preload="metadata"
      aria-label={nom} controlsList={secureMode ? 'nodownload' : undefined}
      className="w-full aspect-video max-h-[70dvh] rounded-md bg-muted object-contain"
      onLoadStart={() => setErreur(false)} onError={() => setErreur(true)}>
      Votre navigateur ne peut pas lire cette vidéo.
    </video>
    {erreur && <p role="alert" className="text-sm text-destructive">Impossible de lire cette vidéo. Réouvrez le cours ou vérifiez que le MP4 utilise les codecs H.264/AAC.</p>}
  </div>;
}