const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'js/registration.js'), 'utf8');
const dropdownCode = source.slice(source.indexOf('function getLocationDataModule()'), source.indexOf('/* =========================================================\n   COMPETITION CARD SELECTION'));
const buildCode = source.slice(source.indexOf('function buildRegistrationData()'), source.indexOf('/* =========================================================\n   SEND REGISTRATION'));
class Select {
    constructor() {
        this.options = []; this.listeners = {}; this._value = ''; this.required = true; this.disabled = false;
        this.classList = {add() {}, remove() {}};
    }
    set innerHTML(value) { assert.equal(value, ''); this.options = []; this._value = ''; }
    get value() { return this._value; }
    set value(value) { this._value = this.options.some(option => option.value === value) ? value : ''; }
    get selectedIndex() { return this.options.findIndex(option => option.value === this.value); }
    appendChild(option) { this.options.push(option); }
    addEventListener(event, callback) { this.listeners[event] = callback; }
    async choose(value) { this.value = value; await this.listeners.change(); }
}
const states = {IN: [{name:'Maharashtra', iso2:'MH'}, {name:'Karnataka', iso2:'KA'}], US:[{name:'California',iso2:'CA'}]};
function harness(overrides = {}) {
    const data = {
        getCountries: async () => [{name:'India',iso2:'IN'}, {name:'United States',iso2:'US'}],
        getStatesOfCountry: async code => states[code] || [],
        getCitiesOfState: async () => [{name:'Pune'}],
        ...overrides
    };
    const inputs = {name:{value:'Test Participant'},email:{value:'test@example.com'},gender:{value:'other'},institutionOrganization:{value:'Test School'},heardFrom:{value:'Friend'}};
    const context = {
        countrySelect:new Select(),stateSelect:new Select(),citySelect:new Select(),
        countryHelp:{textContent:''},stateHelp:{textContent:''},cityManual:{value:'',hidden:true,required:false},
        locationDataModulePromise:Promise.resolve(data),selectedCountryCode:'',selectedStateCode:'',
        setPhoneCountryCodeOptions() {},failures:[],showFailureModal(message) {this.failures.push(message);},
        console:{error() {}},
        document:{createElement:()=>({value:'',textContent:'',dataset:{}}),getElementById:id=>inputs[id],querySelectorAll:()=>[{value:'bhagavad_gita_quiz'}]},
        validateParticipantAge:()=>true,ageInput:{value:'20'},participantGroupSelect:{value:'youth_adult'},
        getParticipantGroup:()=>({}),getEligibleCompetitions:()=>['bhagavad_gita_quiz'],instituteFlow:null,
        showCompetitionError(){throw new Error('Unexpected competition error');},
        buildInternationalPhone:()=>'+919876543210',phoneCountryCode:{},phone:{},whatsappCountryCode:{},whatsapp:{},sameAsPhone:{checked:true}
    };
    context.showFailureModal = message => context.failures.push(message);
    vm.createContext(context);vm.runInContext(dropdownCode + '\n' + buildCode, context);
    return context;
}
const values = select => select.options.map(option => option.value);
const turn = () => new Promise(resolve => setImmediate(resolve));
function deferred() { let resolve; const promise = new Promise(done=>{resolve=done;}); return {promise,resolve}; }

test('both registration forms remove country/state text inputs and load the revised shared script', () => {
    for (const name of ['registration.html','institute-registration.html']) {
        const html = fs.readFileSync(path.join(root,name),'utf8');
        assert(!html.includes('id="countryManual"'));
        assert(!html.includes('id="stateManual"'));
        assert(html.includes('id="cityManual"'));
        assert.match(html, /id="country"[^>]*required/);
        assert.match(html, /id="state"[^>]*required/);
        assert(html.includes('id="countryHelp"') && html.includes('id="stateHelp"'));
        assert(html.includes('registration.js?v=20261220-repeat'));
    }
    assert(!source.includes('countryManual') && !source.includes('stateManual'));
});

test('countries and states contain listed choices only; valid choices reach both registration payloads', async () => {
    const h=harness();await h.loadCountries();
    assert.deepEqual(values(h.countrySelect),['','India','United States']);
    await h.countrySelect.choose('India');
    assert.deepEqual(values(h.stateSelect),['','Karnataka','Maharashtra']);
    await h.stateSelect.choose('Maharashtra');await h.citySelect.choose('Pune');
    for (const institute of [null,{}]) {
        h.instituteFlow=institute;
        const payload=h.buildRegistrationData();
        assert.equal(payload.country,'India');assert.equal(payload.state,'Maharashtra');assert.equal(payload.city,'Pune');
    }
});

test('city manual entry still works without opening manual country/state input', async () => {
    const h=harness();await h.loadCountries();await h.countrySelect.choose('India');await h.stateSelect.choose('Maharashtra');
    await h.citySelect.choose('__other__');h.cityManual.value='  Local Town  ';
    assert.equal(h.buildRegistrationData().city,'Local Town');
    assert.equal(h.buildRegistrationData().country,'India');
    assert.equal(h.cityManual.required,true);
});

test('missing or unlisted country/state choices cannot produce a registration payload', async () => {
    const h=harness();await h.loadCountries();
    assert.equal(h.buildRegistrationData(),null);
    await h.countrySelect.choose('India');assert.equal(h.buildRegistrationData(),null);
    await h.stateSelect.choose('Maharashtra');h.stateSelect.value='Made-up state';assert.equal(h.buildRegistrationData(),null);
    h.countrySelect.value='__other__';assert.equal(h.buildRegistrationData(),null);
    assert.match(h.failures.at(-1),/from the lists/);
});

test('country loading failure and an empty country response do not enable manual entry', async () => {
    for (const getCountries of [async()=>{throw new Error('offline');},async()=>[]]) {
        const h=harness({getCountries});await h.loadCountries();
        assert.deepEqual(values(h.countrySelect),['']);assert.match(h.countryHelp.textContent,/Refresh/);
        assert.equal(h.cityManual.hidden,true);assert.equal(h.buildRegistrationData(),null);
    }
});

test('state loading failure allows retry through the country selection, without Other', async () => {
    let attempts=0;
    const h=harness({getStatesOfCountry:async()=>{if(!attempts++)throw new Error('offline');return states.IN;}});
    await h.loadCountries();await h.countrySelect.choose('India');
    assert.deepEqual(values(h.stateSelect),['']);assert.match(h.stateHelp.textContent,/retry/);
    assert.equal(h.buildRegistrationData(),null);assert.equal(h.cityManual.hidden,true);
    await h.countrySelect.choose('India');await h.stateSelect.choose('Maharashtra');
    assert.equal(h.buildRegistrationData().state,'Maharashtra');
});

test('empty state lists show support guidance and cannot be submitted as a free-text state', async () => {
    const h=harness({getStatesOfCountry:async()=>[]});await h.loadCountries();await h.countrySelect.choose('India');
    assert.deepEqual(values(h.stateSelect),['']);assert.match(h.stateHelp.textContent,/support@gitanushilanam.net/);
    assert.equal(h.buildRegistrationData(),null);
});

test('a late response for the previous country cannot replace the current state list', async () => {
    const india=deferred(),us=deferred();
    const h=harness({getStatesOfCountry:code=>code==='IN'?india.promise:us.promise});await h.loadCountries();
    const old=h.countrySelect.choose('India'), current=h.countrySelect.choose('United States');await turn();
    us.resolve(states.US);await current;india.resolve(states.IN);await old;
    assert.deepEqual(values(h.stateSelect),['','California']);
    await h.stateSelect.choose('California');assert.equal(h.buildRegistrationData().country,'United States');
    assert.equal(h.buildRegistrationData().state,'California');
});

test('late city responses and a reset cannot restore an old location', async () => {
    const maharashtra=deferred(),karnataka=deferred();
    const h=harness({getCitiesOfState:(_country,state)=>state==='MH'?maharashtra.promise:karnataka.promise});
    await h.loadCountries();await h.countrySelect.choose('India');
    const old=h.stateSelect.choose('Maharashtra'),current=h.stateSelect.choose('Karnataka');await turn();
    karnataka.resolve([{name:'Bengaluru'}]);await current;
    h.resetLocationFields();maharashtra.resolve([{name:'Pune'}]);await old;
    assert.equal(h.countrySelect.value,'');assert.deepEqual(values(h.stateSelect),['']);assert.deepEqual(values(h.citySelect),['']);
    assert.equal(h.cityManual.hidden,true);assert.equal(h.buildRegistrationData(),null);
});

test('both forms disable completion of previous participant fields and stay inert until initialized', () => {
    for (const file of ['registration.html', 'institute-registration.html']) {
        const html = fs.readFileSync(path.join(root, file), 'utf8');
        assert.match(html, /<form id="competitionForm"[^>]*autocomplete="off"[^>]*inert/);
        const fields = html.match(/<(?:input|select)\b[^>]*>/g).filter(tag => !tag.includes('type="checkbox"'));
        assert.ok(fields.length > 10);
        for (const field of fields) assert.match(field, /autocomplete="off"/);
        assert.match(html, /src="js\/registration-window.js\?/);
    }
});
