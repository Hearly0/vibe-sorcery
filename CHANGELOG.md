# Notes de version

## 1.2.2

- **Inventaire** : l'équipement porté tient en deux lignes de deux cases compactes, qui ne débordent plus d'un panneau étroit. Chaque case montre le nom de la pièce portée, sans bouton : toutes les pièces s'ouvrent depuis la liste.

## 1.2.0

Pour l'avoir : `/plugin`, mets à jour Vibe Sorcery, puis `/reload-plugins`. Ta sauvegarde est gardée.

### Nouveautés
- **Bouton Skin** à côté du niveau : choisis le sorcier ou Claude, ton équipement suit.
- **Icônes pixel partout**, plus aucun emoji dans le panneau.

### Équilibrage
- **Combats bien plus durs.** Les monstres ont plus de PV : il faut 2 à 3 sorts pour en venir à bout. Ils frappent plus fort à chaque niveau, alors pour avancer sans tomber KO il faut un meilleur équipement, de nouveaux sorts et des améliorations.
- **Le multiplicateur de difficulté compte vraiment.** Une requête difficile fait bien plus mal et rapporte aussi plus : à une difficulté ×1,5, l'or et l'XP sont ×1,8 ; à ×2, ils sont ×2,8. Un KO coûte 60 % de l'or et 50 % de l'XP du prompt.
- **Les sorts ne peuvent plus être mis au repos.** Garder seulement le sort le plus fort le faisait sortir à 100 % : tous les sorts débloqués sont désormais dans le tirage.
- Les soins (repos, sanctuaires) se comptent en % des PV max.

### Corrections
- **L'équipement est gardé d'une session à l'autre.** Avec plusieurs sessions ouvertes, une session restée en arrière-plan pouvait remettre l'ancien équipement en sauvegardant. Chaque session reprend maintenant la dernière sauvegarde avant de la modifier.
- **Inventaire** : cliquer sur un objet ne fait plus sauter la vue quand on fait défiler. L'inventaire, le choix du skin et le bouton « Tout vendre » s'adaptent à un panneau étroit.
- Les projectiles de certains sorts restaient affichés après la mort des monstres : ils disparaissent maintenant à l'impact.
