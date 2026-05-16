
import mongoose from 'mongoose';
import { Schema } from 'mongoose';

// Define Schemas locally to avoid import issues with NestJS decorators if not using nest context
// OR simpler: use the raw mongoose connection and loose typing for the seed script.

const connectDB = async () => {
  try {
    await mongoose.connect('mongodb://localhost:27017/ai_voice_system');
    console.log('MongoDB Connected');
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
};

const seedData = async () => {
  await connectDB();

  // 1. Clear Data
  const collections = await mongoose.connection.db.collections();
  for (let collection of collections) {
    if (collection.collectionName === 'exams' || collection.collectionName === 'students') {
       await collection.deleteMany({});
       console.log(`Cleared ${collection.collectionName}`);
    }
  }

  // 2. Create Exam
  const examData = {
    name: '2025-2026学年云南师大附中高二（上）期中数学试卷',
    subject: '数学',
    grade: '高二',
    totalScore: 150,
    questions: [
      { number: 1, type: 'choice', maxScore: 5, content: '若复数 z 满足 z＝i（l﹣i），则 z＝（ ）\nA．﹣1﹣i \nB．﹣1+i \nC．1﹣i \nD．1+i', standardAnswer: 'D' },
      { number: 2, type: 'choice', maxScore: 5, content: '直线 3x − 3y + 2025 = 0 的倾斜角为（ ）\nA．π/6 \nB．π/3 \nC．2π/3 \nD．5π/6', standardAnswer: 'B' },
      { number: 3, type: 'choice', maxScore: 5, content: '双曲线 E：x^2 − y^2/a^2 = 1(a＞0)的一个焦点为 F（﹣2，0），则 E 的渐近线方程为（ ）\nA．y＝±(3/2)x \nB．y＝±x \nC．y＝±√3 x \nD．y＝±3x', standardAnswer: 'C' },
      { number: 4, type: 'choice', maxScore: 5, content: '已知 a→ = (1，t，2)为直线 l 的一个方向向量，n→ = ( t/2 ， 1/2 ，1)为平面α的一个法向量，若 l⊥α，则 t 的值为（ ）\nA．﹣1 \nB．1 \nC．﹣2 \nD．2', standardAnswer: 'A' },
      { number: 5, type: 'choice', maxScore: 5, content: '已知 a＞0 且 a≠1，m∈{ a，a^2 }，n∈{1，a}，则 log_m n 为偶数的概率为（ ）\nA．2/3 \nB．3/4 \nC．1/3 \nD．1/4', standardAnswer: 'B' },
      { number: 6, type: 'choice', maxScore: 5, content: '将函数 g（x）＝sin2x 右移 π/12个单位得到函数 f（x）＝sin（2x﹣φ），则 f（x）＝sin（2x﹣φ）的一条对称轴为 x＝（ ）\nA．π/6 \nB．2π/3 \nC．π/2 \nD．5π/6', standardAnswer: 'A' },
      { number: 7, type: 'choice', maxScore: 5, content: '已知圆 C：x^2+y^2﹣6y＝0 与直线 l：x﹣y+6＝0 交于 A，B 两点，则|AB|＝（ ）\nA．3√2 \nB．3√3 \nC．2√2 \nD．4√2', standardAnswer: 'A' },
      { number: 8, type: 'choice', maxScore: 5, content: '已知双曲线 x^2/a^2 − y^2/b^2 = 1(a＞0，b＞0)的左右焦点分别为 F1，F2，过 F1 的直线交双曲线左支于 A，B，AF1→ = 3F1B→，且 |AF1→| = |AF2→|，则双曲线的离心率 e＝（ ）\nA．√10/2 \nB．3/2 \nC．√2 \nD．√7/2', standardAnswer: 'A' },
      { number: 9, type: 'multiple_choice', maxScore: 6, content: '△ABC 的三个顶点是 A（0，1），B（1，﹣1），C（3，1），下列说法正确的是（ ）\nA．边 BC 上的中线所在的直线的方程：x+2y﹣2＝0\nB．边 BC 上的高所在的直线的方程：y＝﹣x+1\nC．过点 A，且平行于边 BC 的直线的方程：y＝x+1\nD．过点 B，且在 x 轴、y 轴上的截距相等的直线的方程：x﹣y﹣2＝0', standardAnswer: 'AC' },
      { number: 10, type: 'multiple_choice', maxScore: 6, content: '已知抛物线 E：x^2＝2y 的焦点为 F，准线为 l，A（x1，y1），B（x2，y2）为抛物线 E 上两动点，下列说法正确的是（ ）\nA．l 的方程为：y＝﹣1\nB．若 AF⊥y 轴，则|AF|＝1\nC．若直线 AB 的斜率为 1，则 x1+x2＝2\nD．以|AB|为直径的圆与 l 相切或相交', standardAnswer: 'BCD' },
      { number: 11, type: 'multiple_choice', maxScore: 6, content: '在长方体 ABCD﹣A1B1C1D1 中，AB＝AD＝2，AA1＝3，E，F 分别为 AB，AD 的中点，M，N 分别为棱 BB1，CB1 上的动点，则下列说法正确的是（ ）\nA．三棱锥 D﹣A1C1N 的体积为定值\nB．AM+MN 的最小值为 √13\nC．若 BM＝1，则平面 EFM 截长方体所得截面为五边形\nD．若 M 为中点，则三棱锥 M﹣FBC 的外接球表面积为 (17/2)π', standardAnswer: 'ABD' },
      { number: 12, type: 'fill', maxScore: 5, content: '样本数据 1，2，4，5，8 的方差为 ______', standardAnswer: '5.2' },
      { number: 13, type: 'fill', maxScore: 5, content: '已知 P 是椭圆 x^2/3 + y^2/2 = 1 上的一点，且点 P 在第一象限，以点 P 及焦点 F1，F2 为顶点的三角形的面积等于 1，则点 P 的坐标为 ______', standardAnswer: '(√3/2, 1) or something similar' },
      { number: 14, type: 'fill', maxScore: 5, content: '已知圆 C：（x﹣2）^2+（y﹣2）^2＝r^2（r＞0）在 y 轴右侧，点 P 在 y 轴上运动，以 PC 为直径的圆与圆 C 交于点 A，B，且|PA|最小值为 √2，点 D 为直线 AB 与直线 PC 的交点，O 为坐标原点，则 r＝ ______，OD 最小值＝ ______', standardAnswer: 'Unknown' },
      { number: 15, type: 'essay', maxScore: 13, content: '在△ABC 中，内角 A，B，C 所对边分别为 a，b，c，面积为 S，且 S = AB→ ⋅ AC→．\n（1）求 cosA；\n（2）若 C = π/4，c = √10，求 S．', standardAnswer: 'See solution' },
      { number: 16, type: 'essay', maxScore: 15, content: '已知抛物线 C：y^2＝4x 与直线 l：x﹣y﹣2＝0 交于 A，B 两点．\n（1）求|AB|；\n（2）若线段 AB 的垂直平分线交 x 轴于点 M，求 MA→ ⋅ MB→ 的值．', standardAnswer: 'See solution' },
      { number: 17, type: 'essay', maxScore: 15, content: '如图，在四棱锥 P﹣ABCD 中，△PAD 是等边三角形，O 为线段 AD 中点，PO⊥AC，BC∥AD，AB⊥AD，AD＝2，AB＝BC＝1，E 为 PD 上一点．\n（1）证明：平面 ACE⊥平面 POB；\n（2）若 E 为 PD 中点，求平面 PAB 与平面 EAC 所成夹角的余弦值．', standardAnswer: 'See solution' },
      { number: 18, type: 'essay', maxScore: 17, content: '已知 f（x）＝e^x﹣e^{﹣x}，g（2x）＝[f（x）]^2+2，x∈R．\n（1）求 g（x）的解析式，并判断 f（x），g（x）的单调性（无需证明）；\n（2）若∀x∈（0，+∞），[f（x）]^2﹣mf（x）+1≥0，求实数 m 的取值范围；\n（3）若 φ(x) = f(x) ln(g(2x)) + a，h(x) = { φ(x), x＜2; f(x), x≥2 }，∀x0 ∈ (1/e^2, 1)，h（x）＝φ（x0）有两个实数根，求实数 a 的取值范围．', standardAnswer: 'See solution' },
      { number: 19, type: 'essay', maxScore: 17, content: '已知椭圆 E：x^2/a^2 + y^2/b^2 = 1(a＞b＞0)的焦距为 2，M(1, 3/2)为椭圆 E 上一点．\n（1）求 E 的方程；\n（2）椭圆 E 的左、右顶点为 A，B，直线 l 与 E 交于不同的两点 C，D（不与 A，B 重合），直线 AC 与直线 BD 的斜率满足 k_AC＝3k_BD，且直线 AC 与直线 BD 交于点 G，直线 AD 与直线 BC 交于点 H．\n（i）求证：直线 GH 为定直线；\n（ii）求四边形 GHCD 面积 S 的最小值．', standardAnswer: 'See solution' }
    ],
    createdAt: new Date(),
    updatedAt: new Date()
  };

  const db = mongoose.connection.db;
  const examsCol = db.collection('exams');
  await examsCol.insertOne(examData);
  console.log('Exam Seeded');

  // 3. Create Student
  const studentData = {
    name: '张三',
    studentNumber: '2025001',
    class: '高二(1)班',
    createdAt: new Date(),
    updatedAt: new Date()
  };
  
  const studentsCol = db.collection('students');
  await studentsCol.insertOne(studentData);
  console.log('Student Seeded');

  process.exit(0);
};

seedData();
