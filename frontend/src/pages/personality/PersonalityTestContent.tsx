// Markup of the Prakriti / Guna test in the SANYOD design system (D-27). The quiz itself is driven
// by personalityTest.legacy.ts, which finds its elements by id and toggles these classes:
// .active (test buttons), .progress-container, .question-counter, .navigation-buttons,
// and renders .question-container/.option-item, .suggestion-category and the kundli output.
// Keep every id and those class names. Elements that are empty here get their text from that script. Styles: src/styles/pages/personality-test.page.css
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { TempleDawn } from '@/components/ui/TempleDawn';

function TestHero() {
  const { t } = useTranslation('health');
  const { t: tc } = useTranslation();
  return (
    <section className="page-hero scenic-hero compact">
      <TempleDawn />
      <div className="container position-relative" style={{ zIndex: 1 }}>
        <nav className="crumbs" aria-label={tc('breadcrumb')}>
          <Link to="/">{tc('home')}</Link>
          <span>{t('test.name')}</span>
        </nav>
        <div className="eyebrow-deva">प्रकृति · गुण · कर्म</div>
        <h1 id="testTitle">
          {t('test.title')}
        </h1>
        <p id="testDescription" className="lead"></p>
      </div>
    </section>
  );
}

function Toolbar() {
  const { t } = useTranslation('health');
  return (
    <div className="pt-toolbar">
      <div className="segmented test-tabs" role="group" aria-label={t('test.choose')}>
        <button type="button" className="test-tab active" id="physicalTab">
          <i className="fas fa-heartbeat"></i> {t('test.physical')}
        </button>
        <button type="button" className="test-tab" id="emotionsTab">
          <i className="fas fa-brain"></i> {t('test.emotions')}
        </button>
        <button type="button" className="test-tab" id="kundliTab">
          <i className="fas fa-star-and-crescent"></i> {t('test.karma')}
        </button>
      </div>
    </div>
  );
}

function Quiz() {
  return (
    <>
      <div className="progress-container" aria-hidden="true">
        <div className="progress-bar" id="progressBar"></div>
      </div>
      <div id="questionCounter" className="question-counter">
        <span id="currentQuestion">1</span> / <span id="totalQuestions">21</span>
      </div>
      <form id="quizForm"></form>
      <div className="navigation-buttons">
        <button type="button" className="btn btn-light nav-btn prev-btn" id="prevBtn" disabled>
          <i className="fas fa-arrow-left"></i> <span id="prevText"></span>
        </button>
        <button type="button" className="btn btn-primary nav-btn next-btn" id="nextBtn">
          <span id="nextText"></span> <i className="fas fa-arrow-right"></i>
        </button>
        <button type="button" className="btn btn-success nav-btn submit-btn" id="submitBtn">
          <i className="fas fa-check"></i> <span id="submitText"></span>
        </button>
      </div>
    </>
  );
}

function Kundli() {
  return (
    <div className="kundli-container" id="kundliContainer">
      <form id="kundliForm" className="kundli-form">
        <div className="row g-3">
          <div className="col-md-6">
            <label className="form-label" htmlFor="name" id="nameLabel"></label>
            <input type="text" className="form-control" id="name" name="name" required />
          </div>
          <div className="col-md-6">
            <label className="form-label" htmlFor="place" id="placeLabel"></label>
            <input type="text" className="form-control" id="place" name="place" required />
          </div>
          <div className="col-md-6">
            <label className="form-label" htmlFor="dob" id="dobLabel"></label>
            <input type="text" className="form-control" id="dob" name="dob" placeholder="DD/MM/YYYY" inputMode="numeric" required />
          </div>
          <div className="col-md-6">
            <label className="form-label" htmlFor="time" id="timeLabel"></label>
            <input type="text" className="form-control" id="time" name="time" placeholder="HH:MM" inputMode="numeric" required />
          </div>
          <div className="col-12">
            <button type="submit" className="btn btn-primary btn-lg w-100 kundli-submit-btn" id="kundliSubmitBtn"></button>
          </div>
        </div>
      </form>
      <div id="kundliOutput" className="kundli-output"></div>
    </div>
  );
}

function GunaScore({ guna }: { guna: 'sattva' | 'rajas' | 'tamas' }) {
  return (
    <div className={`guna-score ${guna}-score`}>
      <div className={`guna-name ${guna}-name`} id={`${guna}Text`}></div>
      <div className={`guna-value ${guna}-value`} id={`${guna}Score`}>
        0
      </div>
      <div className="progress-bar-container">
        <div className={`progress-bar-fill ${guna}-bar`} id={`${guna}Bar`}></div>
      </div>
      <div className="percentage-value" id={`${guna}Percentage`}>
        0%
      </div>
    </div>
  );
}

function Result() {
  const { t } = useTranslation('health');
  return (
    <div className="result-container" id="resultContainer">
      <div className="text-center">
        <div className="eyebrow">{t('test.result')}</div>
        <h2 className="result-header" id="resultHeader"></h2>
        <div className="guna-result" id="gunaResult"></div>
      </div>
      <div className="guna-scores">
        <GunaScore guna="sattva" />
        <GunaScore guna="rajas" />
        <GunaScore guna="tamas" />
      </div>
      <div className="guna-description" id="gunaDescription"></div>
      <div className="suggestions-container" id="suggestionsContainer">
        <h3 className="suggestions-title h4" id="suggestionsTitle"></h3>
        <div id="suggestionsContent"></div>
      </div>
      <div className="d-flex flex-wrap justify-content-center gap-2 mt-4">
        <Link to="/spirituality/personal-guidance" className="btn btn-primary">
          <i className="fas fa-user-friends"></i> {t('test.guidance')}
        </Link>
        <Link to="/courses" className="btn btn-light">
          <i className="fas fa-play-circle"></i> {t('test.courses')}
        </Link>
      </div>
    </div>
  );
}

export default function PersonalityTestContent() {
  const { t } = useTranslation('health');
  return (
    <>
      <TestHero />
      <section className="section">
        <div className="container container-narrow">
          <Toolbar />
          <div className="card-flat prakriti-test-container">
            <div className="header-image" id="headerImage">
              <h2 id="headerImageText"></h2>
            </div>
            <Quiz />
            <Kundli />
            <Result />
          </div>
          <p className="small text-muted text-center mt-4 mb-0">
            <i className="fas fa-info-circle me-1"></i>
            {t('test.private')}
          </p>
        </div>
      </section>
    </>
  );
}
