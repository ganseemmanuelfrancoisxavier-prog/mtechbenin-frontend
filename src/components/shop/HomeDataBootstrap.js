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

function homepageMediaRecords() {
  return [
    useHeroStore.getState().medias,
    useAbonnementStore.getState(),
    useProductStore.getState().products,
    useProductStore.getState().featuredProducts,
    useAdStore.getState().ads,
    useClientMediaStore.getState().medias,
  ];
}

export default function HomeDataBootstrap({ children }) {
  useEffect(() => {
    const preloadHomepage = () => preloadMediaInBackground(homepageMediaRecords());

    const heroRefresh = useHeroStore.getState().fetchHero().finally(() => {
      // Amorce en premier le média affiché. Les autres sections attendent un
      // court instant pour ne pas concurrencer la première image vidéo.
      const hero = useHeroStore.getState().getActiveMedias()[0];
      preloadMediaInBackground(hero ? [hero] : []);
      window.setTimeout(preloadHomepage, 1800);
    });

    const refreshes = [
      useCategoryStore.getState().fetchCategories(),
      heroRefresh,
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

    // Prépare les médias des sections dès que leurs données sont prêtes.
    // Le catalogue complet continue ensuite en arrière-plan et ajoute ses médias.
    void Promise.allSettled(refreshes).then(() => {
      void useProductStore.getState().fetchProducts().finally(preloadHomepage);
    });
  }, []);

  return children;
}
