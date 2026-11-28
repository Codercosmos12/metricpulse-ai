import { ParsedDataset, parseCsvText } from '../utils/csvParser';

const B2B_CLIENT_REVENUE_CSV = `Client,Company,ID,Status,Channel,Amount,ConversionRate,Date
Elena Rostova,"Northstar Logistics",CA-2048,Completed,Organic,"$24,500.00",5.42%,2026-11-25
Marcus Vance,"Vance & Co. Cloud",CA-2047,In review,Partner,"$18,200.00",4.65%,2026-11-24
Claire Moreau,"Atelier Financial",CA-2046,Completed,Direct,"$31,800.00",6.10%,2026-11-23
Devon Brooks,"Kestrel Robotics",CA-2045,Pending,Paid,"$12,400.00",3.85%,2026-11-22
Sora Takahashi,"Kanso Systems",CA-2044,Completed,Organic,"$28,900.00",5.75%,2026-11-21
Hannah Lindqvist,"Fjord Health Labs",CA-2043,Completed,Referral,"$15,600.00",4.92%,2026-11-19
Julian Mercer,"Meridian Freight",CA-2042,In review,Direct,"$21,350.00",4.40%,2026-11-18
Priya Nair,"Veridian Analytics",CA-2041,Completed,Organic,"$19,750.00",5.18%,2026-11-16
Lucas Sterling,"Sterling BioWorks",CA-2040,Pending,Paid,"$9,800.00",3.45%,2026-11-15
Nadia Al-Mansoor,"Horizon Grid",CA-2039,Completed,Partner,"$27,400.00",5.30%,2026-11-13
Owen Gallagher,"Boreal Energy",CA-2038,In review,Organic,"$14,250.00",4.12%,2026-11-11
Amara Okafor,"Sable Commerce",CA-2037,Completed,Referral,"$16,800.00",4.88%,2026-11-09
Mateo Alvarez,"Solstice Mobility",CA-2036,Completed,Organic,"$22,400.00",5.05%,2026-11-07
Chloe Bennett,"Harborline Capital",CA-2035,Completed,Direct,"$26,150.00",5.60%,2026-11-05
Ethan Park,"Cinder Security",CA-2034,Pending,Paid,"$11,500.00",3.72%,2026-11-04
Freya Lindholm,"Nordic Telemetry",CA-2033,Completed,Partner,"$19,300.00",4.79%,2026-11-02
Liam O'Connor,"Cloverfield SaaS",CA-2032,In review,Organic,"$15,900.00",4.34%,2026-10-30
Zara Patel,"Aurelia Biotech",CA-2031,Completed,Direct,"$23,700.00",5.21%,2026-10-28
Noah Goldstein,"Summit Ledger",CA-2030,Completed,Referral,"$14,850.00",4.67%,2026-10-25
Maya Lin,"Vector Aerospace",CA-2029,Pending,Paid,"$10,450.00",3.58%,2026-10-22
Henrik Solberg,"Fjell Robotics",CA-2028,Completed,Organic,"$18,600.00",4.95%,2026-10-19
Camille Laurent,"Maison Digital",CA-2027,In review,Partner,"$16,100.00",4.28%,2026-10-16
Tariq Hassan,"Crescent Cloud",CA-2026,Completed,Organic,"$20,900.00",5.14%,2026-10-14
Grace Kim,"Loomis Retail AI",CA-2025,Completed,Direct,"$17,450.00",4.76%,2026-10-11`;

const ECOMMERCE_STORE_SALES_CSV = `OrderID,Customer,ProductCategory,Region,OrderValue,Units,FulfillmentStatus,OrderDate
ORD-8830,Sophia Nguyen,Electronics,"North America","$1,240.00",3,Delivered,2026-11-25
ORD-8829,Daniel Weber,"Home & Living",Europe,"$485.50",2,Shipped,2026-11-25
ORD-8828,Aiko Sato,Apparel,APAC,"$312.00",4,Delivered,2026-11-24
ORD-8827,Lucas Silva,Accessories,LATAM,"$198.75",3,Processing,2026-11-24
ORD-8826,Emma Thompson,Electronics,Europe,"$2,150.00",2,Delivered,2026-11-23
ORD-8825,Noah Martinez,Beauty,"North America","$164.00",5,Delivered,2026-11-23
ORD-8824,Mia Kowalski,"Home & Living",Europe,"$890.00",1,Shipped,2026-11-22
ORD-8823,Oliver Grant,Apparel,"North America","$420.25",6,Pending,2026-11-22
ORD-8822,Mei Chen,Electronics,APAC,"$1,680.00",4,Delivered,2026-11-21
ORD-8821,Hugo Bernard,Accessories,Europe,"$245.00",2,Delivered,2026-11-20
ORD-8820,Isabella Rossi,"Home & Living",Europe,"$735.00",3,Shipped,2026-11-20
ORD-8819,James Wilson,Electronics,"North America","$1,495.00",2,Delivered,2026-11-19
ORD-8818,Yuna Kim,Beauty,APAC,"$288.40",6,Delivered,2026-11-19
ORD-8817,Mateo Fernandez,Apparel,LATAM,"$376.00",4,Processing,2026-11-18
ORD-8816,Charlotte Brooks,Accessories,"North America","$159.90",2,Delivered,2026-11-18
ORD-8815,Liam Patel,Electronics,APAC,"$1,920.00",3,Shipped,2026-11-17
ORD-8814,Amelia Clark,"Home & Living","North America","$612.00",2,Delivered,2026-11-16
ORD-8813,Felix Wagner,Apparel,Europe,"$529.00",5,Delivered,2026-11-16
ORD-8812,Aria Robinson,Beauty,"North America","$215.50",4,Pending,2026-11-15
ORD-8811,Sebastien Roy,Electronics,"North America","$1,110.00",1,Delivered,2026-11-14
ORD-8810,Nora Johansson,"Home & Living",Europe,"$940.00",2,Delivered,2026-11-14
ORD-8809,Diego Morales,Accessories,LATAM,"$182.00",3,Shipped,2026-11-13
ORD-8808,Hannah Becker,Beauty,Europe,"$340.00",7,Delivered,2026-11-12
ORD-8807,Ethan Carter,Apparel,"North America","$468.00",4,Delivered,2026-11-12
ORD-8806,Chloe Dubois,Electronics,Europe,"$1,540.00",2,Processing,2026-11-11
ORD-8805,Kenji Nakamura,"Home & Living",APAC,"$785.00",3,Delivered,2026-11-10
ORD-8804,Olivia Jenkins,Accessories,"North America","$274.50",5,Delivered,2026-11-09
ORD-8803,Victor Popov,Electronics,Europe,"$2,340.00",4,Delivered,2026-11-08
ORD-8802,Maya Sharma,Beauty,APAC,"$195.00",3,Shipped,2026-11-07
ORD-8801,Benjamin Lee,Apparel,"North America","$389.00",3,Delivered,2026-11-06`;

const SAAS_SUBSCRIPTION_METRICS_CSV = `AccountName,PlanTier,AcquisitionChannel,MRR,Seats,ChurnRisk,SignupDate
"Acme Robotics",Enterprise,Organic,"$4,800.00",120,Low,2025-03-14
"Veloce Cloud",Growth,Paid,"$1,650.00",42,Low,2025-06-22
"Lumina Labs",Scale,Partner,"$2,400.00",65,Medium,2025-08-05
"Stratos Security",Enterprise,Direct,"$6,200.00",160,Low,2024-11-19
"Tidal Analytics",Starter,Organic,"$450.00",12,High,2026-04-03
"Monarch Fintech",Enterprise,Partner,"$5,400.00",140,Low,2025-01-28
"Quarry Data",Growth,Paid,"$1,350.00",35,Medium,2025-10-12
"Bramble Commerce",Scale,Referral,"$2,100.00",54,Low,2025-09-17
"PulseOps AI",Growth,Organic,"$1,800.00",48,Low,2026-01-09
"Redwood Health",Enterprise,Direct,"$7,100.00",195,Low,2024-09-04
"Kiteworks Studio",Starter,Paid,"$390.00",10,High,2026-07-21
"Cobalt Logistics",Scale,Partner,"$2,950.00",78,Medium,2025-12-01
"Harbor Bio",Growth,Organic,"$1,520.00",38,Low,2026-02-15
"Summit Freight",Enterprise,Direct,"$4,950.00",125,Low,2025-04-30
"Opal Design",Starter,Referral,"$520.00",14,Medium,2026-05-11
"Aurora Compute",Enterprise,Organic,"$8,400.00",220,Low,2024-07-18
"Zephyr Retail",Growth,Paid,"$1,280.00",30,High,2026-03-27
"Beacon Legal",Scale,Direct,"$2,650.00",68,Low,2025-11-08
"Pinecone Energy",Growth,Partner,"$1,740.00",44,Medium,2026-01-24
"Vantage Media",Starter,Paid,"$480.00",12,High,2026-08-14
"Cascade Cloud",Enterprise,Organic,"$5,900.00",150,Low,2025-02-06
"Atlas Manufacturing",Scale,Partner,"$3,150.00",84,Low,2025-07-19
"Granite Systems",Growth,Referral,"$1,490.00",36,Medium,2026-06-02
"Solis Biotech",Enterprise,Direct,"$6,600.00",175,Low,2024-12-11
"Vertex Robotics",Scale,Organic,"$2,780.00",72,Low,2025-05-29`;

export const BUILTIN_SAMPLE_DATASETS: ParsedDataset[] = [
  parseCsvText(B2B_CLIENT_REVENUE_CSV, {
    id: 'sample-b2b-revenue',
    name: 'B2B Client Revenue',
    fileName: 'b2b_client_revenue.csv',
    uploadedAt: '2026-11-26T00:00:00.000Z',
  }),
  parseCsvText(ECOMMERCE_STORE_SALES_CSV, {
    id: 'sample-ecommerce-sales',
    name: 'E-Commerce Store Sales',
    fileName: 'ecommerce_store_sales.csv',
    uploadedAt: '2026-11-26T00:00:00.000Z',
  }),
  parseCsvText(SAAS_SUBSCRIPTION_METRICS_CSV, {
    id: 'sample-saas-metrics',
    name: 'SaaS Subscription Metrics',
    fileName: 'saas_subscription_metrics.csv',
    uploadedAt: '2026-11-26T00:00:00.000Z',
  }),
];
