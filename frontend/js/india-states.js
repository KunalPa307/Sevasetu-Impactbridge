(function () {
  const STATES_AND_UTS = [
    // 28 States
    'Andhra Pradesh',
    'Arunachal Pradesh',
    'Assam',
    'Bihar',
    'Chhattisgarh',
    'Goa',
    'Gujarat',
    'Haryana',
    'Himachal Pradesh',
    'Jharkhand',
    'Karnataka',
    'Kerala',
    'Madhya Pradesh',
    'Maharashtra',
    'Manipur',
    'Meghalaya',
    'Mizoram',
    'Nagaland',
    'Odisha',
    'Punjab',
    'Rajasthan',
    'Sikkim',
    'Tamil Nadu',
    'Telangana',
    'Tripura',
    'Uttar Pradesh',
    'Uttarakhand',
    'West Bengal',
    // 8 Union Territories
    'Andaman and Nicobar Islands',
    'Chandigarh',
    'Dadra and Nagar Haveli and Daman and Diu',
    'Delhi',
    'Jammu and Kashmir',
    'Ladakh',
    'Lakshadweep',
    'Puducherry'
  ];

  function populateStateSelect(selectOrId, { includeAll = false, placeholder = 'Select State / UT', selected = '' } = {}) {
    const el = typeof selectOrId === 'string' ? document.getElementById(selectOrId) : selectOrId;
    if (!el) return;

    const options = [];
    if (includeAll) {
      options.push(`<option value="All">All States & UTs (${STATES_AND_UTS.length})</option>`);
    } else if (placeholder) {
      options.push(`<option value="">${placeholder}</option>`);
    }

    for (const s of STATES_AND_UTS) {
      const isSel = selected && s.toLowerCase() === selected.toLowerCase() ? ' selected' : '';
      options.push(`<option value="${s}"${isSel}>${s}</option>`);
    }
    el.innerHTML = options.join('');
  }

  window.SevaStates = {
    STATES_AND_UTS,
    populateStateSelect
  };
})();
