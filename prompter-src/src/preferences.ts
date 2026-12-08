export const PREFERENCES_VERSION=2;
/** Migrate only engine/AI policy. Do not touch scripts, cursor, display or microphone. */
export function migratePreferences<T extends {speechEngine:string;aiEnabled:boolean;keys:object}>(defaults:T,saved?:Partial<T>&{preferencesVersion?:number}){
  const merged={...defaults,...saved,keys:{...defaults.keys,...saved?.keys},preferencesVersion:PREFERENCES_VERSION};
  if(saved?.preferencesVersion!==PREFERENCES_VERSION){merged.speechEngine='smart';merged.aiEnabled=true;}
  // Technical overrides are session-only, never resurrected by old persistent settings.
  merged.speechEngine='smart';
  return merged;
}
