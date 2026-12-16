const workspace = import.meta.env.BASE_URL + '?view=workspace';

export function LandingPage({ missing }: { missing: boolean }) {
  return <div className="insilico-home">
    <header className="home-wrap home-nav">
      <a className="home-brand" href={import.meta.env.BASE_URL}><span aria-hidden="true">I</span>InSilico</a>
      <nav aria-label="Main"><a href="#workflow">Workflow</a><a href="#evidence">Methods &amp; evidence</a><a className="home-button" href={workspace}>Open simulator</a></nav>
    </header>
    <main>
      {missing && <p className="home-wrap" role="status">Page unavailable. <a href={import.meta.env.BASE_URL}><u>Return to the homepage</u></a> or open the simulator below.</p>}
      <section className="home-wrap home-hero">
        <div>
          <p className="home-kicker">Virtual pharmacokinetics lab</p>
          <h1>Explore how drugs move through the body.</h1>
          <p>Give a virtual dose, follow its path through the body, and compare how different physiology assumptions change the result.</p>
          <a className="home-button" href={workspace}>Start a simulation <span aria-hidden="true">↗</span></a>
        </div>
        <figure className="home-preview"><img src={import.meta.env.BASE_URL + 'simulator-preview.png'} alt="InSilico workspace showing the 3D anatomy model and plasma concentration chart" width={1440} height={900} /><figcaption>3D anatomy and simulated plasma exposure</figcaption></figure>
      </section>
      <section id="workflow" className="home-workflow">
        <div className="home-wrap">
          <h2>From a virtual dose to a research record</h2>
          <ol>
            <li><h3>Set up a case</h3><p>Choose a compound, route, dose schedule, and physiology profile. Add hypothetical health conditions to look up sourced cautions.</p></li>
            <li><h3>Compare the response</h3><p>Pin the reference run, change a profile, and compare plasma exposure and elimination over the same time window. Inspect organs in 3D or open Fabrica Atlas.</p></li>
            <li><h3>Export the evidence</h3><p>Save a research record with the run parameters, model output, and available condition-specific sources.</p></li>
          </ol>
        </div>
      </section>
      <section id="evidence" className="home-evidence">
        <div className="home-wrap">
          <div><h2>Methods and evidence</h2><p>Review the model assumptions, published cautions, and sources behind a run.</p></div>
          <div><p>InSilico is designed for research education. The outputs describe modeled exposure and elimination. Use current labels and clinical advice for medication decisions.</p>
            <a href={workspace}>View methods in the simulator <span aria-hidden="true">↗</span></a></div>
        </div>
      </section>
    </main>
  </div>;
}
