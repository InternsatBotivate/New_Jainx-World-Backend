import axios from "axios";

// Per-partner token cache: { [partnerKey]: { token, expiresAt } }
const tokenCache = {};

const getPartnerCredentials = (partner) => {
  const input = (partner || "JAINX_WORLD").toUpperCase();

  // Flexible mapping: allow "ITG" to match "JAINX_ITG"
  let key = input;
  if (input === "ITG") key = "JAINX_ITG";
  if (input === "WORLD") key = "JAINX_WORLD";

  const credMap = {
    JAINX_WORLD: {
      username: process.env.JAINX_WORLD_USERNAME,
      password: process.env.JAINX_WORLD_PASSWORD,
      apiKey: process.env.JAINX_WORLD_API_KEY,
      partnerId: process.env.JAINX_WORLD_PARTNERID,
    },
    JAINX_ITG: {
      username: process.env.JAINX_ITG_USERNAME,
      password: process.env.JAINX_ITG_PASSWORD,
      apiKey: process.env.JAINX_ITG_API_KEY,
      partnerId: process.env.JAINX_ITG_PARTNERID,
    },
  };

  const creds = credMap[key] || credMap["JAINX_WORLD"];
  console.log(`Using credentials for partner key: ${key} (requested: ${partner})`);
  return creds;
};

export const fetchHpToken = async (partner) => {
  const creds = getPartnerCredentials(partner);
  // Use the canonical key from creds for caching if we store it, or just stick to the requested partner
  const cacheKey = (partner || "JAINX_WORLD").toUpperCase();
  const cached = tokenCache[cacheKey];

  if (cached && Date.now() < cached.expiresAt) {
    console.log(`Token cache hit for partner: ${cacheKey}`);
    return cached.token;
  }

  console.log(`Fetching new HP token for partner: ${cacheKey}`);
  const { username, password } = creds;

  try {
    const response = await axios.post(
      process.env.HP_TOKEN_URL,
      new URLSearchParams(),
      {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        auth: { username, password },
      },
    );

    const { access_token, expires_in } = response.data;

    tokenCache[cacheKey] = {
      token: access_token,
      // Subtract 60s buffer before expiry
      expiresAt: Date.now() + (expires_in - 60) * 1000,
    };

    console.log(`Token fetched and cached for partner: ${cacheKey}`);
    return access_token;
  } catch (error) {
    console.error(`Error fetching HP token for ${cacheKey}:`, error.response?.data || error.message);
    throw error;
  }
};

export const fetchCompensationData = async (params) => {
  const partner = params?.partner || "JAINX_WORLD";
  const creds = getPartnerCredentials(partner);

  const apiParams = {
    ...params,
    partnerid: params?.partnerid || params?.partnerId || creds.partnerId,
    quarter: params?.quarter || process.env.HP_QUARTER,
  };

  // Clean up keys not needed by HP API
  delete apiParams.partnerId;
  delete apiParams.partner;

  console.log(`Fetching compensation data for partner: ${partner}`, { ...apiParams, partnerid: apiParams.partnerid });

  try {
    const token = await fetchHpToken(partner);

    const response = await axios.get(process.env.HP_PROGRAM_URL, {
      params: apiParams,
      headers: {
        token,
        "x-api-key": creds.apiKey,
      },
    });

    console.log("Compensation data fetched successfully");
    return response.data;
  } catch (error) {
    console.error(`Error fetching compensation data for ${partner}:`, error.response?.data || error.message);
    throw error;
  }
};
