export function renderAbout() {
  return `
    <section class="info-intro">
      <p class="eyebrow">ABOUT BALAY</p>
      <h1>A place to stay.<br>A little closer to home.</h1>
      <p class="info-lead">Finding a boarding house is part of starting a new chapter. Balay brings property details, monthly rent and room availability together so students can explore their options in one place.</p>
      <a class="button" href="#browse">Explore boarding houses <span aria-hidden="true">→</span></a>
    </section>
    <section class="grid info-cards" aria-label="What you can do with Balay">
      <article class="card"><p class="eyebrow">01 / EXPLORE</p><h2>Find a place that fits</h2><p>Search by house name or location, set a monthly budget, and filter for the amenities that matter to you.</p></article>
      <article class="card"><p class="eyebrow">02 / COMPARE</p><h2>Know the details</h2><p>Read property descriptions, compare monthly rent, and check available rooms. Explore the map when a property has location coordinates.</p></article>
      <article class="card"><p class="eyebrow">03 / CONNECT</p><h2>Take the next step</h2><p>Use a student account to send inquiries to landlords. Confirm availability, house rules and rental terms directly before making a decision.</p></article>
    </section>
    <section class="info-banner"><div><p class="eyebrow">FOR STUDENTS AND LANDLORDS</p><h2>Better information. An easier search.</h2><p>Balay helps students discover boarding houses and gives landlords a place to present their available rooms.</p></div><a class="button secondary" href="#landlords">Learn about listing a property</a><p><a href="/architecture">System architecture</a> · <a href="/compare">AI comparison</a></p></section>`;
}

export function renderLandlords(user) {
  const isLandlord = user?.role === 'landlord';
  const isStudent = user?.role === 'student';
  const action = isLandlord
    ? '<a class="button" href="#edit/new">Add a listing <span aria-hidden="true">→</span></a><a class="button secondary" href="#mine">My listings</a>'
    : isStudent
      ? '<p class="muted">You are signed in with a student account. Listing management requires a landlord account.</p>'
      : '<a class="button" href="#register">Create a landlord account <span aria-hidden="true">→</span></a><a class="button secondary" href="#login">Already have an account? Sign in</a>';
  return `
    <section class="info-intro">
      <p class="eyebrow">FOR LANDLORDS</p>
      <h1>Make room for<br>someone’s next chapter.</h1>
      <p class="info-lead">Give students the information they need to discover your boarding house. Keep your property details, monthly rent and room availability in one place.</p>
      <div class="row">${action}</div>
    </section>
    <section class="grid info-cards" aria-label="Listing your boarding house">
      <article class="card"><p class="eyebrow">01 / CREATE</p><h2>Introduce your property</h2><p>Add the boarding house name, address, description, monthly rent, amenities and number of available rooms.</p></article>
      <article class="card"><p class="eyebrow">02 / LOCATE</p><h2>Put it on the map</h2><p>Find coordinates from your address, then check that they point to the correct property. Students can explore the location from your listing.</p></article>
      <article class="card"><p class="eyebrow">03 / MANAGE</p><h2>Keep listings up to date</h2><p>Edit your own listings when prices or availability change. Archive a listing when you no longer want it shown in the public catalog.</p></article>
    </section>
    <section class="info-banner"><div><p class="eyebrow">BEFORE YOU LIST</p><h2>A few details make a big difference.</h2><p>Prepare a complete address, accurate rent, amenities and current room availability. Describe house rules clearly and double-check your map location.</p></div><a class="button secondary" href="#browse">See the public catalog</a></section>`;
}
