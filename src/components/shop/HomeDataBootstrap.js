"use client";

import { useEffect } from "react";
import useCategoryStore from "@/store/categoryStore";
import useHeroStore from "@/store/heroStore";
import useAbonnementStore from "@/store/abonnementStore";
import useProductStore from "@/store/productStore";
import useReviewStore from "@/store/reviewStore";
import useAdStore from "@/store/adStore";
import useClientMediaStore from "@/store/clientMediaStore";
import { preloadMediaInBackground } from "@/lib/preloadAssets";

function whenIdle(callback) {
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(callback, { timeout: 8000 });
  } else {
    window.setTimeout(callback, 1000);
  }
}

export default function HomeDataBootstrap({ children }) {
  useEffect(() => {
    // Affiche la page sans attendre le réseau ; toutes les données publiques se
    // rafraîchissent ensuite en parallèle, puis les pages et médias sont préparés.
    const refreshes = [
      useCategoryStore.getState().fetchCategories(),
      useHeroStore.getState().fetchHero(),
      useAbonnementStore.getState().fetchServices(),
      useProductStore.getState().fetchFeaturedProducts(),
      useReviewStore.getState().fetchFeaturedReviews(),
      useClientMediaStore.getState().fetchMedias(),
      (async () => {
        try {
          await useAdStore.persist.rehydrate();
        } catch (error) {
          console.error("Erreur restauration annonces", error);
        }
        await useAdStore.getState().fetchAds();
      })(),
    ];

    // Le catalogue complet est préparé dès que le navigateur est au repos :
    // sa prochaine page s'ouvre avec les données et les médias déjà en cache.
    void Promise.allSettled(refreshes).then(() => {
      whenIdle(() => {
        void useProductStore.getState().fetchProducts().finally(() => {
          const records = [
            useHeroStore.getState().medias,
            useAbonnementStore.getState(),
            useProductStore.getState().products,
            useProductStore.getState().featuredProducts,
            useAdStore.getState().ads,
            useClientMediaStore.getState().medias,
          ];
          preloadMediaInBackground(records);
        });
      });
    });
  }, []);

  return children;
}
