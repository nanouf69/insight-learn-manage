import { courseDisplaySupport } from "@/lib/courseDisplaySupport";
import FileLastModified from "./FileLastModified";

export default function CourseModificationDates({ fichiers }: { fichiers?: { nom: string; url: string }[] }) {
  if (!fichiers?.length) return <p className="text-xs text-muted-foreground">Date de dernière modification indisponible</p>;
  return <div className="space-y-1 text-xs text-muted-foreground">
    {fichiers.map((f) => <p key={`${f.url}:${f.nom}`} className="break-words"><span className="font-medium">{f.nom} : </span><FileLastModified url={courseDisplaySupport(f.url).url} /></p>)}
  </div>;
}