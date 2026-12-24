# Sealed test, run once

280 pages, 2458 drawn shapes. The sketches are by real people; the pages and photos are made by a computer (see `bench/RULES.md`).

| What | Result |
|---|---|
| Shapes read right | **2387 of 2458 (97%)** |
| Missed | 48 |
| Mixed up with another kind | 23 |
| Invented | 62 |
| Pages with every shape right and nothing invented | **206 of 280 (74%)** |
| Ground ink found | 98.4% |
| Marked as ground and really ground | 99.4% |
| Same answer as a perfect reading to "can home be reached?" | 241 of 260 (93%) |
| Middle time per page, on a 4-core computer | 0.5 s |

| Shape | Read right |
|---|---|
| face | 255 of 260 (98%) |
| house | 251 of 260 (97%) |
| star | 967 of 989 (98%) |
| mushroom | 407 of 418 (97%) |
| zigzag | 507 of 531 (95%) |

Mixed up: zigzag as star 7, mushroom as zigzag 5, house as star 3, star as zigzag 3, face as mushroom 2, mushroom as star 2, house as face 1.
Invented: star 31, zigzag 21, mushroom 8, house 2.

| Kind of page | Result |
|---|---|
| tidy | 177/182 found, 1 mixed up, 7 invented, 15/20 pages fully right |
| messy | 172/173 found, 1 mixed up, 3 invented, 16/20 pages fully right |
| touching | 168/173 found, 1 mixed up, 6 invented, 15/20 pages fully right |
| lined | 162/166 found, 1 mixed up, 7 invented, 14/20 pages fully right |
| grid | 186/189 found, 1 mixed up, 5 invented, 14/20 pages fully right |
| shadow | 163/168 found, 1 mixed up, 3 invented, 15/20 pages fully right |
| dark | 177/181 found, 2 mixed up, 3 invented, 15/20 pages fully right |
| tilt | 190/194 found, 0 mixed up, 5 invented, 15/20 pages fully right |
| blur | 176/178 found, 1 mixed up, 1 invented, 17/20 pages fully right |
| pencil | 170/177 found, 3 mixed up, 1 invented, 14/20 pages fully right |
| small | 168/185 found, 8 mixed up, 8 invented, 9/20 pages fully right |
| crowded | 320/333 found, 3 mixed up, 7 invented, 12/20 pages fully right |
| doodles | 158/159 found, 0 mixed up, 6 invented, 15/20 pages fully right |
| blank | 0/0 found, 0 mixed up, 0 invented, 20/20 pages fully right |

Pages with a mistake: 74. Each page is listed in `sealed.json`.
