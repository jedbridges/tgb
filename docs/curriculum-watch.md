# Curriculum watch

Schools change their reading lists, and for a few weeks after a change the old list is what
every other site still shows. This file says where each list lives, when it tends to move and
how to update ours. A scheduled check reads it twice a month. The YAML files in
`src/content/programs/` are the record of what each list said last time.

## Where to look

| Program | Official page | When it moves |
| --- | --- | --- |
| St. John's | [Annapolis seminar schedule](https://www.sjc.edu/academic-programs/undergraduate/classes/seminar/annapolis-undergraduate-readings), [library guide by year](https://libguides.sjc.edu/programtexts) | Each semester: January and August. Spring 2027 said "Coming Soon" on 2027-01-01 |
| Columbia | [Literature Humanities](https://www.college.columbia.edu/core-curriculum/classes/literature-humanities), [Contemporary Civilization](https://www.college.columbia.edu/core-curriculum/classes/contemporary-civilization) | Revised about every three years. In effect since 2024-25, so the next is likely for fall 2027; look from April |
| Yale Directed Studies | [Syllabi](https://directedstudies.yale.edu/ds-syllabi), [catalog entry](https://catalog.yale.edu/ycps/subjects-of-instruction/directed-studies) | January and September. Still showing 2024-25 on 2027-01-01 |
| Notre Dame PLS | [Great Books Seminars](https://pls.nd.edu/the-major/courses/great-books-seminars/) and the PDFs it links | Any time; the PDFs carry a date in the file name |
| Chicago Basic Program | [Four-year sequence](https://graham.uchicago.edu/program/basic-program-of-liberal-education/) | Summer; the Shakespeare and novel tutorials change by year |
| Thomas Aquinas College | [Syllabus](https://www.thomasaquinas.edu/a-liberating-education/syllabus) | Rarely |
| Saint Mary's Integral | [Curriculum page](https://www.stmarys-ca.edu/academics/liberal-arts/integral-program/integral-program-curriculum) and the PDF it links | Autumn. Still linking 2022-23 on 2027-01-01 |
| Boston College Perspectives | [Common texts](https://www.bc.edu/content/bc-web/schools/morrissey/departments/philosophy/undergraduate/perspectives-program/perspectives1.html) | Autumn |
| Boston University Core | [Books](https://www.bu.edu/core/books) | Each semester. Spring 2027 not shown on 2027-01-01 |
| Mercer | [The books](https://greatbooks.mercer.edu/the-books/) | Changes expected for 2026-27 and 2027-28 |
| Biola Torrey | [Reading list](https://www.biola.edu/torrey/academics/reading-list) | The PDF is dated, 9 July 2025 on 2027-01-01. The site bars automated fetching of it, so never work around that: compare the date or link the page shows, and ask the owner for the file when it moves |

The Harvard Classics, Great Books of the Western World and Adler's list are finished
publications and are not watched.

## Open questions

- Columbia's Contemporary Civilization page, in a stored copy with no date, names Christine de
  Pizan's *The Book of the Body Politic*, where our list has *The Book of the City of Ladies*.
  The copy may be older than our list, which was read on 2026-09-21, so nothing was changed
  and that page's `checked` date was left alone. Settle it from a fresh copy.

## How to update a list

1. Compare the whole list, not the summary: works added, dropped, moved or reordered, and the
   assigned translation where the school names one. A page that fails to load, a stored copy
   with no date, or a partial reading is not evidence of a change. Get a second look first.
2. Edit the YAML: items in the school's order, `sourceNote`, and `listFor` when the year moves.
   Correct a segment description only where it names an author no longer on the list; the
   validator refuses those. Write no other prose.
3. A work with no guide here goes in the `sourceNote` as "Not listed because not yet on this
   site", with `partial: true`. Then open a `growth` issue asking for the guide, since a newly
   assigned book is one students are about to buy.
4. Move `checked` only after reading the program's own page in full, and only when the list
   changed or the date is over 60 days old. Readers and search engines see it, so it must be
   true.
5. Never record an ISBN from a syllabus without the usual confirmation.
6. Run the three checks, open a ready PR, and confirm the deploy. IndexNow tells Bing on deploy.
