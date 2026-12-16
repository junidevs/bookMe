# 0026. Budżet rysowania sceny 3D

**Status:** przyjęta, 2026-12

**Kontekst:** czas klatki w CI zależy od maszyny i programowego WebGL, więc słabo nadaje się na próg w testach.

**Decyzja:**

- Po każdej klatce scena zapisuje na canvasie `data-draw-calls`, `data-triangles`, `data-geometries` i `data-textures` z `renderer.info`.
- Test e2e pilnuje limitów: najwyżej 80 wywołań rysowania, 180 tys. trójkątów, 90 geometrii, 12 tekstur.

**Po co:** te liczby nie zależą od sprzętu, a rosną, gdy ktoś doda siatki bez scalania albo zapomni zwolnić geometrię.

**Skutki:** dziś scena ma ok. 58 wywołań i 144 tys. trójkątów po pełnym ruchu kamery. Limity mają zapas na nowe elementy.
